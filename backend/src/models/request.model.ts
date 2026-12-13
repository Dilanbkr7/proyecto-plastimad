import type { RowDataPacket } from "mysql2/promise";
import { getPool, type Db } from "../config/db.js";
import type { CommercialRequest, NewRequest } from "../types/request.js";
import type { RequestStatus } from "../utils/request-rules.js";

/** MySQL devuelve JSON ya leído; MariaDB lo entrega como texto. */
function json<T>(value: unknown): T | null {
  if (value === null || value === undefined) return null;
  if (typeof value !== "string") return value as T;
  try {
    return JSON.parse(value) as T;
  } catch {
    return null;
  }
}

function toRequest(row: RowDataPacket): CommercialRequest {
  return {
    ...(row as CommercialRequest),
    product_snapshot: json(row.product_snapshot),
    delivery: json(row.delivery),
    items: json(row.items),
  };
}

/** Quién mira: el administrador ve todo; el cliente, solo lo suyo. */
type Viewer = { admin: boolean; userId: string };

/** Pedidos y solicitudes (tabla requests). */
export const RequestModel = {
  /** Bandeja: los más recientes primero, con el nombre del cliente y del producto. */
  async list(viewer: Viewer, db: Db = getPool()) {
    const [rows] = await db.query<RowDataPacket[]>(
      `SELECT r.*, u.name customer_name, u.email customer_email,
         COALESCE(JSON_UNQUOTE(JSON_EXTRACT(r.product_snapshot, '$.name')), p.name) product_name
       FROM requests r
       JOIN users u ON u.id = r.user_id
       LEFT JOIN products p ON p.id = r.product_id
       WHERE (? = TRUE OR r.user_id = ?)
       ORDER BY r.updated_at DESC
       LIMIT 500`,
      [viewer.admin, viewer.userId],
    );
    return rows.map(toRequest);
  },

  /** Detalle de un pedido, con el origen y resumen de la imagen si la tiene. */
  async findForViewer(id: string, viewer: Viewer, db: Db = getPool()) {
    const [rows] = await db.query<RowDataPacket[]>(
      `SELECT r.*, u.name customer_name, u.email customer_email,
         a.context analysis_context, JSON_UNQUOTE(JSON_EXTRACT(a.result, '$.summary')) analysis_summary
       FROM requests r
       JOIN users u ON u.id = r.user_id
       LEFT JOIN analyses a ON a.id = r.analysis_id
       WHERE r.id = ? AND (? = TRUE OR r.user_id = ?)`,
      [id, viewer.admin, viewer.userId],
    );
    return rows[0] ? toRequest(rows[0]) : null;
  },

  /** Bloquea el pedido mientras se cambia su estado o calificación. */
  async findForUpdate(id: string, viewer: Viewer, db: Db) {
    const [rows] = await db.query<RowDataPacket[]>(
      "SELECT id, status, payment_method, rating FROM requests WHERE id = ? AND (? = TRUE OR user_id = ?) FOR UPDATE",
      [id, viewer.admin, viewer.userId],
    );
    return (
      (rows[0] as
        | { id: string; status: RequestStatus; payment_method: "cod" | null; rating: number | null }
        | undefined) ?? null
    );
  },

  /** Cambia el estado (si se indica) y marca la última actividad. */
  async touch(id: string, status: RequestStatus | null, db: Db) {
    await db.query(
      "UPDATE requests SET status = COALESCE(?, status), updated_at = CURRENT_TIMESTAMP(3) WHERE id = ?",
      [status, id],
    );
  },

  async rate(id: string, rating: number, db: Db) {
    await db.query("UPDATE requests SET rating = ?, rated_at = CURRENT_TIMESTAMP(3) WHERE id = ?", [rating, id]);
  },

  /** Pedido ya creado con la misma clave de compra (reintento o doble clic). */
  async findByCheckoutKey(userId: string, key: string, db: Db = getPool()) {
    const [rows] = await db.query<RowDataPacket[]>(
      "SELECT id, estimated_total_cents FROM requests WHERE user_id = ? AND checkout_key = ?",
      [userId, key],
    );
    return (rows[0] as { id: string; estimated_total_cents: number } | undefined) ?? null;
  },

  async create(r: NewRequest, db: Db) {
    await db.query(
      `INSERT INTO requests (id, user_id, product_id, title, description, quantity, color, unit_price_cents,
         estimated_total_cents, product_snapshot, delivery, payment_method, checkout_key, items, analysis_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'cod', ?, ?, ?)`,
      [
        r.id,
        r.user_id,
        r.product_id,
        r.title.slice(0, 150),
        r.description,
        r.quantity,
        r.color,
        r.unit_price_cents,
        r.estimated_total_cents,
        r.product_snapshot === null ? null : JSON.stringify(r.product_snapshot),
        JSON.stringify(r.delivery),
        r.checkout_key,
        r.items === null ? null : JSON.stringify(r.items),
        r.analysis_id ?? null,
      ],
    );
  },
};

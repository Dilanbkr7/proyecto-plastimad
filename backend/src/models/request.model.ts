import type { RowDataPacket } from "mysql2/promise";
import { getPool, type Db } from "../config/db.js";
import type { NewRequest } from "../types/request.js";

/** Pedidos y solicitudes (tabla requests). */
export const RequestModel = {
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
         estimated_total_cents, product_snapshot, delivery, payment_method, checkout_key, items)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'cod', ?, ?)`,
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
      ],
    );
  },
};

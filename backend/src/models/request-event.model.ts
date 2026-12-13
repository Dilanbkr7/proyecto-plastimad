import { randomUUID } from "node:crypto";
import type { RowDataPacket } from "mysql2/promise";
import { getPool, type Db } from "../config/db.js";
import type { RequestEvent } from "../types/request.js";

/** Mensajes y cambios de estado de un pedido (tabla request_events). */
export const RequestEventModel = {
  async create(
    e: {
      request_id: string;
      author_id: string;
      message: string;
      status: string | null;
      system: boolean;
      internal?: boolean;
    },
    db: Db,
  ) {
    await db.query(
      "INSERT INTO request_events (id, request_id, author_id, message, status, internal, `system`) VALUES (?, ?, ?, ?, ?, ?, ?)",
      [randomUUID(), e.request_id, e.author_id, e.message, e.status, e.internal ?? false, e.system],
    );
  },

  /** Conversación en orden; las notas internas solo las ve el administrador. */
  async listForRequest(requestId: string, admin: boolean, db: Db = getPool()) {
    const [rows] = await db.query<RowDataPacket[]>(
      `SELECT e.*, u.name author_name
       FROM request_events e
       JOIN users u ON u.id = e.author_id
       WHERE e.request_id = ? AND (? = TRUE OR e.internal = FALSE)
       ORDER BY e.created_at`,
      [requestId, admin],
    );
    return rows as RequestEvent[];
  },
};

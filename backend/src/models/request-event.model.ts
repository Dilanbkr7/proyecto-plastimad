import { randomUUID } from "node:crypto";
import type { Db } from "../config/db.js";

/** Mensajes y cambios de estado de un pedido (tabla request_events). */
export const RequestEventModel = {
  async create(
    e: { request_id: string; author_id: string; message: string; status: string | null; system: boolean },
    db: Db,
  ) {
    await db.query(
      "INSERT INTO request_events (id, request_id, author_id, message, status, `system`) VALUES (?, ?, ?, ?, ?, ?)",
      [randomUUID(), e.request_id, e.author_id, e.message, e.status, e.system],
    );
  },
};

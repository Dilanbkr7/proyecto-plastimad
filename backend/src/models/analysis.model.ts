import type { RowDataPacket } from "mysql2/promise";
import { getPool, type Db } from "../config/db.js";
import type { AnalysisResult } from "../types/analysis.js";

/** Imágenes guardadas con los pedidos (tabla analyses). */
export const AnalysisModel = {
  async create(
    a: { id: string; user_id: string; image: Uint8Array; context: string; result: AnalysisResult; total_cents: number },
    db: Db = getPool(),
  ) {
    await db.query(
      "INSERT INTO analyses (id, user_id, image, context, result, total_cents) VALUES (?, ?, ?, ?, ?, ?)",
      [a.id, a.user_id, Buffer.from(a.image), a.context, JSON.stringify(a.result), a.total_cents],
    );
  },

  /** Imagen: solo para su dueño o el administrador. */
  async image(id: string, viewer: { admin: boolean; userId: string }, db: Db = getPool()) {
    const [rows] = await db.query<RowDataPacket[]>(
      "SELECT image FROM analyses WHERE id = ? AND (user_id = ? OR ? = TRUE)",
      [id, viewer.userId, viewer.admin],
    );
    return (rows[0]?.image as Buffer | undefined) ?? null;
  },
};

import type { ResultSetHeader, RowDataPacket } from "mysql2/promise";
import { getPool, type Db } from "../config/db.js";
import type { Feedback, FeedbackKind, FeedbackStatus } from "../types/feedback.js";

const SELECT = "SELECT f.*, u.name customer_name FROM feedback f JOIN users u ON u.id = f.user_id";

/** Quejas y sugerencias (tabla feedback). */
export const FeedbackModel = {
  /** El administrador ve todas; el cliente, solo las suyas. */
  async list(viewer: { admin: boolean; userId: string }, db: Db = getPool()) {
    const [rows] = await db.query<RowDataPacket[]>(
      `${SELECT} WHERE (? = TRUE OR f.user_id = ?) ORDER BY f.updated_at DESC LIMIT 500`,
      [viewer.admin, viewer.userId],
    );
    return rows as Feedback[];
  },

  async findById(id: string, db: Db = getPool()) {
    const [rows] = await db.query<RowDataPacket[]>(`${SELECT} WHERE f.id = ?`, [id]);
    return (rows[0] as Feedback | undefined) ?? null;
  },

  async create(
    data: { id: string; user_id: string; kind: FeedbackKind; subject: string; message: string },
    db: Db = getPool(),
  ) {
    await db.query("INSERT INTO feedback (id, user_id, kind, subject, message) VALUES (?, ?, ?, ?, ?)", [
      data.id,
      data.user_id,
      data.kind,
      data.subject,
      data.message,
    ]);
  },

  /** Guarda la respuesta si el mensaje no está resuelto. Devuelve si cambió. */
  async respond(id: string, status: FeedbackStatus, response: string, db: Db = getPool()) {
    const [result] = await db.query<ResultSetHeader>(
      "UPDATE feedback SET status = ?, response = ?, updated_at = CURRENT_TIMESTAMP(3) WHERE id = ? AND status <> 'resolved'",
      [status, response, id],
    );
    return result.affectedRows > 0;
  },
};

import type { RowDataPacket } from "mysql2/promise";
import { getPool, type Db } from "../config/db.js";
import type { User } from "../types/user.js";

export const SessionModel = {
  /** Crea una sesión que caduca en 7 días. Solo se guarda el hash del token. */
  async create(tokenHash: string, userId: string, db: Db = getPool()) {
    await db.query(
      "INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, NOW(3) + INTERVAL 7 DAY)",
      [tokenHash, userId],
    );
  },

  /** Usuario activo dueño de una sesión vigente. */
  async findUser(tokenHash: string, db: Db = getPool()): Promise<User | null> {
    const [rows] = await db.query<(User & RowDataPacket)[]>(
      `SELECT u.id, u.name, u.email, u.phone, u.company, u.role, u.active, u.created_at
       FROM users u JOIN sessions s ON s.user_id = u.id
       WHERE s.token_hash = ? AND s.expires_at > NOW(3) AND u.active = TRUE`,
      [tokenHash],
    );
    return rows[0] ?? null;
  },

  async delete(tokenHash: string, db: Db = getPool()) {
    await db.query("DELETE FROM sessions WHERE token_hash = ?", [tokenHash]);
  },

  async deleteAllForUser(userId: string, db: Db = getPool()) {
    await db.query("DELETE FROM sessions WHERE user_id = ?", [userId]);
  },
};

import type { RowDataPacket } from "mysql2/promise";
import { getPool, type Db } from "../config/db.js";

/** Enlaces de un solo uso para restablecer la contraseña (30 minutos). */
export const ResetTokenModel = {
  async create(tokenHash: string, userId: string, db: Db = getPool()) {
    await db.query(
      "INSERT INTO reset_tokens (token_hash, user_id, expires_at) VALUES (?, ?, NOW(3) + INTERVAL 30 MINUTE)",
      [tokenHash, userId],
    );
  },

  /** Usa el enlace: lo borra y devuelve su dueño si seguía vigente. */
  async consume(tokenHash: string, db: Db): Promise<string | null> {
    const [rows] = await db.query<({ user_id: string } & RowDataPacket)[]>(
      "SELECT user_id FROM reset_tokens WHERE token_hash = ? AND expires_at > NOW(3) FOR UPDATE",
      [tokenHash],
    );
    await db.query("DELETE FROM reset_tokens WHERE token_hash = ?", [tokenHash]);
    return rows[0]?.user_id ?? null;
  },

  async deleteAllForUser(userId: string, db: Db = getPool()) {
    await db.query("DELETE FROM reset_tokens WHERE user_id = ?", [userId]);
  },
};

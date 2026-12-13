import type { RowDataPacket } from "mysql2/promise";
import { getPool, type Db } from "../config/db.js";

export const RateLimitModel = {
  /**
   * Suma un intento a la clave y devuelve cuántos lleva en la ventana actual.
   * Si la ventana ya venció, vuelve a empezar en 1.
   */
  async hit(keyHash: string, seconds: number, db: Db = getPool()): Promise<number> {
    await db.query(
      `INSERT INTO rate_limits (\`key\`, attempts, reset_at)
       VALUES (?, 1, NOW(3) + INTERVAL ? SECOND)
       ON DUPLICATE KEY UPDATE
         attempts = IF(reset_at < NOW(3), 1, attempts + 1),
         reset_at = IF(reset_at < NOW(3), NOW(3) + INTERVAL ? SECOND, reset_at)`,
      [keyHash, seconds, seconds],
    );
    const [rows] = await db.query<({ attempts: number } & RowDataPacket)[]>(
      "SELECT attempts FROM rate_limits WHERE `key` = ?",
      [keyHash],
    );
    return rows[0]?.attempts ?? 1;
  },
};

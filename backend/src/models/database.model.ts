import type { RowDataPacket } from "mysql2/promise";
import { getPool, type Db } from "../config/db.js";

/**
 * Consultas del visor de la base de datos. Solo se usan nombres de tablas y
 * columnas fijos (lista permitida en el servicio); nunca texto del usuario.
 */
export const DatabaseModel = {
  async version(db: Db = getPool()) {
    const [rows] = await db.query<RowDataPacket[]>("SELECT VERSION() version");
    return String(rows[0]?.version ?? "");
  },

  async count(table: string, db: Db = getPool()) {
    const [rows] = await db.query<RowDataPacket[]>(`SELECT COUNT(*) count FROM \`${table}\``);
    return Number(rows[0]?.count ?? 0);
  },

  async columns(schema: string, table: string, db: Db = getPool()) {
    const [rows] = await db.query<RowDataPacket[]>(
      `SELECT COLUMN_NAME column_name, DATA_TYPE data_type
       FROM information_schema.columns
       WHERE table_schema = ? AND table_name = ?
       ORDER BY ordinal_position`,
      [schema, table],
    );
    return rows as { column_name: string; data_type: string }[];
  },

  async latest(table: string, columns: string[], limit: number, db: Db = getPool()) {
    const list = columns.map((c) => `\`${c}\``).join(", ");
    const [rows] = await db.query<RowDataPacket[]>(
      `SELECT ${list} FROM \`${table}\` ORDER BY created_at DESC LIMIT ${limit}`,
    );
    return rows as Record<string, unknown>[];
  },
};

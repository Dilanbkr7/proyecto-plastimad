import mysql, { type Pool, type PoolConnection } from "mysql2/promise";
import { env } from "./env.js";

/** Un pool o una conexión dentro de una transacción: los modelos aceptan ambos. */
export type Db = Pool | PoolConnection;

let pool: Pool | null = null;

export function getPool(): Pool {
  if (!pool) {
    pool = mysql.createPool({
      ...env.db,
      waitForConnections: true,
      connectionLimit: 10,
      timezone: "Z",
      // BOOLEAN en MySQL es TINYINT(1): se devuelve como true/false.
      typeCast(field, next) {
        if (field.type === "TINY" && field.length === 1) {
          const value = field.string();
          return value === null ? null : value === "1";
        }
        return next();
      },
    });
    // Todas las fechas se guardan y comparan en UTC.
    pool.on("connection", (connection) => {
      connection.query("SET time_zone = '+00:00'");
    });
  }
  return pool;
}

export async function transaction<T>(
  work: (connection: PoolConnection) => Promise<T>,
): Promise<T> {
  const connection = await getPool().getConnection();
  try {
    await connection.beginTransaction();
    const result = await work(connection);
    await connection.commit();
    return result;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

export async function closePool() {
  await pool?.end();
  pool = null;
}

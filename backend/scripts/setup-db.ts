/**
 * Crea la base "plastimad" y sus tablas ejecutando database/schema.sql.
 * Uso: npm run db:setup  (se puede repetir: no borra datos)
 */
import { readFile } from "node:fs/promises";
import mysql from "mysql2/promise";
import { env } from "../src/config/env.js";

const schemaPath = new URL("../../database/schema.sql", import.meta.url);
const sql = (await readFile(schemaPath, "utf8")).replaceAll(
  /\bplastimad\b(?=;|\s+CHARACTER)/g,
  env.db.database,
);

const connection = await mysql.createConnection({
  host: env.db.host,
  port: env.db.port,
  user: env.db.user,
  password: env.db.password,
  allowPublicKeyRetrieval: env.db.allowPublicKeyRetrieval,
  ssl: env.db.ssl,
  multipleStatements: true,
});
try {
  await connection.query(sql);
  const [tables] = await connection.query(`SHOW TABLES FROM \`${env.db.database}\``);
  console.log(`Base "${env.db.database}" lista con ${(tables as unknown[]).length} tablas.`);
} finally {
  await connection.end();
}

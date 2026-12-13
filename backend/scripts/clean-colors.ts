/**
 * Deja en cada producto solo los colores de PLASTIMAD (Negro carbón, Tomate y
 * Celeste). Si a un producto no le queda ninguno, se le asignan los tres.
 * Se puede repetir sin problema. Uso: npm run db:colors
 */
import type { RowDataPacket } from "mysql2";
import { closePool, transaction } from "../src/config/db.js";
import { PLANTER_COLOR_NAMES } from "../src/utils/product-rules.js";

const list = (value: unknown): string[] => {
  const parsed = typeof value === "string" ? JSON.parse(value) : value;
  return Array.isArray(parsed) ? parsed.map(String) : [];
};

try {
  const changed = await transaction(async (db) => {
    const [rows] = await db.query<RowDataPacket[]>("SELECT id, name, colors FROM products FOR UPDATE");
    let count = 0;
    for (const row of rows) {
      const current = list(row.colors);
      const kept = current.filter((c) => PLANTER_COLOR_NAMES.includes(c));
      const next = kept.length ? kept : PLANTER_COLOR_NAMES;
      if (JSON.stringify(next) === JSON.stringify(current)) continue;
      await db.query("UPDATE products SET colors = ? WHERE id = ?", [JSON.stringify(next), row.id]);
      console.log(`${row.name}: ${current.join(", ") || "(sin colores)"} → ${next.join(", ")}`);
      count++;
    }
    return count;
  });
  console.log(changed ? `Se corrigieron ${changed} productos.` : "Todos los productos ya usan los colores de PLASTIMAD.");
} catch (error) {
  console.error("No se pudieron corregir los colores:", error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await closePool();
}

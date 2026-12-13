import { env } from "../config/env.js";
import { DatabaseModel } from "../models/database.model.js";
import { HttpError } from "../utils/http-error.js";

export const tableNames = [
  "users",
  "products",
  "requests",
  "request_events",
  "feedback",
  "audit",
  "sessions",
  "reset_tokens",
  "rate_limits",
  "analyses",
  "chat_messages",
  "personalization_jobs",
] as const;

/** Columnas visibles. Las tablas que no están aquí solo muestran su estructura. */
const views: Record<string, string[]> = {
  users: ["id", "name", "email", "role", "phone", "company", "active", "created_at"],
  products: ["id", "name", "price_cents", "colors", "sizes", "length_cm", "width_cm", "height_cm", "active", "featured"],
  requests: [
    "id", "user_id", "title", "quantity", "color", "unit_price_cents", "estimated_total_cents",
    "payment_method", "delivery", "items", "status", "created_at",
  ],
  request_events: ["id", "request_id", "author_id", "message", "status", "internal", "system", "created_at"],
  feedback: ["id", "user_id", "kind", "subject", "message", "status", "response", "created_at"],
  audit: ["id", "actor_id", "action", "target_id", "created_at"],
};
/** Columnas JSON: MariaDB las entrega como texto y aquí se muestran como datos. */
const jsonColumns = new Set(["colors", "sizes", "delivery", "items"]);
export const ROW_LIMIT = 50;

function readable(row: Record<string, unknown>) {
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(row)) {
    if (jsonColumns.has(key) && typeof value === "string") {
      try {
        result[key] = JSON.parse(value);
        continue;
      } catch {
        // Si no es JSON válido se muestra tal cual.
      }
    }
    result[key] = value;
  }
  return result;
}

export const DatabaseService = {
  /** Resumen de todas las tablas y hasta 50 registros de la elegida. */
  async snapshot(selected: string) {
    if (!tableNames.some((name) => name === selected)) throw new HttpError(400, "Tabla no disponible.");
    const schema = env.db.database;
    const tables = await Promise.all(
      tableNames.map(async (name) => ({
        name,
        count: await DatabaseModel.count(name),
        browsable: Boolean(views[name]),
        columns: await DatabaseModel.columns(schema, name),
      })),
    );
    // Solo se interpolan nombres fijos de la lista permitida; los secretos nunca salen del servidor.
    const rows = views[selected] ? (await DatabaseModel.latest(selected, views[selected], ROW_LIMIT)).map(readable) : [];
    const version = await DatabaseModel.version();
    return {
      engine: /mariadb/i.test(version) ? "MariaDB" : "MySQL",
      schema,
      table: selected,
      tables,
      rows,
      limit: ROW_LIMIT,
    };
  },
};

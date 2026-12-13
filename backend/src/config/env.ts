import { fileURLToPath } from "node:url";

const dbHost = process.env.DB_HOST ?? "localhost";
// MySQL 8 pide su llave pública la primera vez que alguien se conecta con
// contraseña. Pedirla sin cifrado solo es seguro si MySQL está en el mismo
// computador (no viaja por la red), así que se permite únicamente en localhost.
const localDb = ["localhost", "127.0.0.1", "::1"].includes(dbHost);
// DB_SSL=true: la conexión con una base en internet (Railway) viaja cifrada.
// Railway usa un certificado propio que no está firmado por una autoridad pública.
const dbSsl = process.env.DB_SSL === "true" ? { rejectUnauthorized: false } : undefined;

/** Configuración leída de las variables de entorno (archivo .env). */
export const env = {
  port: Number(process.env.PORT ?? 4000),
  appUrl: (process.env.APP_URL ?? "http://localhost:5173").replace(/\/$/, ""),
  db: {
    host: dbHost,
    port: Number(process.env.DB_PORT ?? 3306),
    user: process.env.DB_USER ?? "root",
    password: process.env.DB_PASSWORD ?? "",
    database: process.env.DB_NAME ?? "plastimad",
    allowPublicKeyRetrieval: localDb,
    ssl: dbSsl,
  },
  /** Hugging Face: token y Spaces de Gradio para la personalización. */
  hf: {
    token: () => process.env.HF_TOKEN?.trim() ?? "",
    imageSpace: () => process.env.HF_IMAGE_SPACE_URL?.trim() ?? "",
    /** HF_SIMULATE=true: respuestas simuladas, sin gastar la cuota de Hugging Face. */
    simulate: () => process.env.HF_SIMULATE === "true",
  },
  /** Carpeta public del frontend: allí están las fotos de referencia de las macetas. */
  publicDir: () => process.env.PUBLIC_DIR ?? fileURLToPath(new URL("../../../frontend/public", import.meta.url)),
};

/** La cookie solo viaja por HTTPS cuando la aplicación se publica con HTTPS. */
export const secureCookies = () => env.appUrl.startsWith("https://");

const dbHost = process.env.DB_HOST ?? "localhost";
// MySQL 8 pide su llave pública la primera vez que alguien se conecta con
// contraseña. Pedirla sin cifrado solo es seguro si MySQL está en el mismo
// computador (no viaja por la red), así que se permite únicamente en localhost.
const localDb = ["localhost", "127.0.0.1", "::1"].includes(dbHost);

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
  },
};

/** La cookie solo viaja por HTTPS cuando la aplicación se publica con HTTPS. */
export const secureCookies = () => env.appUrl.startsWith("https://");
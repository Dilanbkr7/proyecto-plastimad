import express from "express";
import { loadUser } from "./middlewares/auth.middleware.js";
import { errorHandler, notFound } from "./middlewares/error.middleware.js";
import { checkOrigin, noStore, requireJson } from "./middlewares/request.middleware.js";
import { apiRoutes } from "./routes/index.js";

export function createApp() {
  const app = express();
  app.disable("x-powered-by");
  // Publicado detrás de Netlify y Render: la IP real del cliente llega en X-Forwarded-For.
  const proxies = Number(process.env.TRUST_PROXY || 0);
  if (proxies > 0) app.set("trust proxy", proxies);
  app.use(express.json({ limit: "64kb" }));
  app.use("/api", noStore, checkOrigin, requireJson, loadUser, apiRoutes);
  app.use(notFound);
  app.use(errorHandler);
  return app;
}

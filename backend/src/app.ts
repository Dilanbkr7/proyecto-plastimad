import express from "express";
import { loadUser } from "./middlewares/auth.middleware.js";
import { errorHandler, notFound } from "./middlewares/error.middleware.js";
import { checkOrigin, noStore, requireJson } from "./middlewares/request.middleware.js";
import { apiRoutes } from "./routes/index.js";

export function createApp() {
  const app = express();
  app.disable("x-powered-by");
  app.use(express.json({ limit: "64kb" }));
  app.use("/api", noStore, checkOrigin, requireJson, loadUser, apiRoutes);
  app.use(notFound);
  app.use(errorHandler);
  return app;
}

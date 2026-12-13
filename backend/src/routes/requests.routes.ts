import { Router } from "express";
import { RequestsController } from "../controllers/requests.controller.js";
import { requireUser } from "../middlewares/auth.middleware.js";

export const requestsRoutes = Router();

// Los pedidos se crean al comprar (POST /api/checkout); aquí se consultan y se conversan.
requestsRoutes.use(requireUser());
requestsRoutes.get("/", RequestsController.list);
requestsRoutes.get("/:id", RequestsController.detail);
requestsRoutes.patch("/:id", RequestsController.update);

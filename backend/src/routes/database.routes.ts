import { Router } from "express";
import { DatabaseController } from "../controllers/database.controller.js";
import { requireUser } from "../middlewares/auth.middleware.js";

export const databaseRoutes = Router();

// Solo el administrador consulta las tablas.
databaseRoutes.use(requireUser("administrator"));
databaseRoutes.get("/", DatabaseController.snapshot);
databaseRoutes.all("/", DatabaseController.readOnly);

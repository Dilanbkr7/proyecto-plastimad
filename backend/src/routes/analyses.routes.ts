import { Router } from "express";
import { AnalysesController } from "../controllers/analyses.controller.js";
import { requireUser } from "../middlewares/auth.middleware.js";

export const analysesRoutes = Router();

analysesRoutes.use(requireUser());
analysesRoutes.get("/:id/image", AnalysesController.image);

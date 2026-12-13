import { Router } from "express";
import { AssistantController } from "../controllers/assistant.controller.js";

export const assistantRoutes = Router();

assistantRoutes.post("/", AssistantController.reply);

import { Router } from "express";
import { FeedbackController } from "../controllers/feedback.controller.js";
import { requireUser } from "../middlewares/auth.middleware.js";

export const feedbackRoutes = Router();

feedbackRoutes.use(requireUser());
feedbackRoutes.get("/", FeedbackController.list);
feedbackRoutes.post("/", FeedbackController.create);
feedbackRoutes.patch("/:id", FeedbackController.respond);

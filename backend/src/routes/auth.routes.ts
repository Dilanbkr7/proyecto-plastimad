import { Router } from "express";
import { AuthController } from "../controllers/auth.controller.js";
import { requireUser } from "../middlewares/auth.middleware.js";

export const authRoutes = Router();

authRoutes.get("/session", AuthController.session);
authRoutes.post("/register", AuthController.register);
authRoutes.post("/login", AuthController.login);
authRoutes.post("/logout", AuthController.logout);
authRoutes.post("/forgot", AuthController.forgot);
authRoutes.post("/reset", AuthController.reset);
authRoutes.post("/profile", requireUser(), AuthController.profile);
authRoutes.post("/password", requireUser(), AuthController.password);

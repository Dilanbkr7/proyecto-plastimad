import express, { Router } from "express";
import { PersonalizationController } from "../controllers/personalization.controller.js";

export const personalizationRoutes = Router();

// La foto llega como formulario multipart (máximo 4,5 MB con los demás campos).
const photoForm = express.raw({ type: "multipart/form-data", limit: "4500kb" });

// Se puede personalizar sin cuenta: la sesión es una cookie propia de 24 horas.
personalizationRoutes.get("/", PersonalizationController.capabilities);
personalizationRoutes.post("/", photoForm, PersonalizationController.submit);
personalizationRoutes.get("/:id", PersonalizationController.poll);
personalizationRoutes.get("/:id/image", PersonalizationController.image);

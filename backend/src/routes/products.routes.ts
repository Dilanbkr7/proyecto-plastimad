import express, { Router } from "express";
import { ProductsController } from "../controllers/products.controller.js";
import { requireUser } from "../middlewares/auth.middleware.js";
import { MEDIA_MAX_BYTES } from "../services/product.service.js";

export const productsRoutes = Router();
const admin = requireUser("administrator");
// Fotos y modelos llegan como bytes (no JSON).
const rawFile = express.raw({ type: () => true, limit: MEDIA_MAX_BYTES });

productsRoutes.get("/", ProductsController.list);
productsRoutes.post("/", admin, ProductsController.create);
productsRoutes.patch("/:id", admin, ProductsController.update);
productsRoutes.delete("/:id", admin, ProductsController.remove);
productsRoutes.get("/:id/:kind", ProductsController.getMedia);
productsRoutes.put("/:id/:kind", admin, rawFile, ProductsController.putMedia);
productsRoutes.delete("/:id/:kind", admin, ProductsController.deleteMedia);

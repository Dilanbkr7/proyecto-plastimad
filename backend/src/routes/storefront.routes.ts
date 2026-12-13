import { Router } from "express";
import { StorefrontController } from "../controllers/storefront.controller.js";

export const storefrontRoutes = Router();

storefrontRoutes.get("/", StorefrontController.show);

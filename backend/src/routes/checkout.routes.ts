import { Router } from "express";
import { CheckoutController } from "../controllers/checkout.controller.js";
import { requireUser } from "../middlewares/auth.middleware.js";

export const checkoutRoutes = Router();

checkoutRoutes.post("/", requireUser(), CheckoutController.create);

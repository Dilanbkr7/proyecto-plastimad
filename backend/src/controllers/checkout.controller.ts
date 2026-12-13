import type { Request, Response } from "express";
import { limit } from "../services/rate-limit.service.js";
import { CheckoutService } from "../services/checkout.service.js";
import { parseCheckout } from "../utils/checkout-validation.js";
import { HttpError } from "../utils/http-error.js";

export const CheckoutController = {
  /** POST /api/checkout: compra contraentrega de una maceta o del carrito. */
  async create(req: Request, res: Response) {
    const user = req.user!;
    if (user.role !== "customer")
      throw new HttpError(
        403,
        "Estás usando una cuenta de administrador. Inicia sesión con una cuenta de cliente para confirmar la compra.",
      );
    await limit(`checkout:${user.id}`, 30, 3600);
    const input = parseCheckout(req.body);
    res.json(input.kind === "cart" ? await CheckoutService.cart(user, input) : await CheckoutService.single(user, input));
  },
};

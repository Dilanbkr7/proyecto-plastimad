import type { Request, Response } from "express";
import { limit } from "../services/rate-limit.service.js";
import { CheckoutService } from "../services/checkout.service.js";
import { parseCheckout } from "../utils/checkout-validation.js";
import { PersonalizationService } from "../services/personalization.service.js";
import { personalizationOwner } from "./personalization.controller.js";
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
    if (input.kind === "cart") return void res.json(await CheckoutService.cart(user, input));
    const proposal = input.personalization_id
      ? await PersonalizationService.readyForOrder(input.personalization_id, personalizationOwner(req))
      : null;
    res.json(await CheckoutService.single(user, input, proposal));
  },
};

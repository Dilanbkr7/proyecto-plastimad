import type { Request, Response } from "express";
import { StorefrontService } from "../services/storefront.service.js";

export const StorefrontController = {
  /** GET /api/storefront */
  async show(_req: Request, res: Response) {
    res.json(await StorefrontService.data());
  },
};

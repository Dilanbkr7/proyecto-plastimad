import type { Request, Response } from "express";
import { DatabaseService } from "../services/database.service.js";
import { HttpError } from "../utils/http-error.js";

export const DatabaseController = {
  /** GET /api/database?table=products: consulta de solo lectura. */
  async snapshot(req: Request, res: Response) {
    const table = typeof req.query.table === "string" && req.query.table ? req.query.table : "products";
    res.json(await DatabaseService.snapshot(table));
  },

  /** Cualquier otro método: el visor nunca modifica datos. */
  readOnly() {
    throw new HttpError(405, "Consulta de solo lectura.");
  },
};

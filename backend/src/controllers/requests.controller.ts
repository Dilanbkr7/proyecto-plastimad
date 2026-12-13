import type { Request, Response } from "express";
import { limit } from "../services/rate-limit.service.js";
import { RequestService } from "../services/request.service.js";
import { parseRequestUpdate } from "../utils/request-validation.js";
import { parseUuid } from "../utils/validation.js";

export const RequestsController = {
  /** GET /api/requests: todos los pedidos (administrador) o los propios (cliente). */
  async list(req: Request, res: Response) {
    res.json({ requests: await RequestService.list(req.user!) });
  },

  /** GET /api/requests/:id: pedido y conversación. */
  async detail(req: Request, res: Response) {
    const id = parseUuid(req.params.id);
    res.json(await RequestService.detail(req.user!, id));
  },

  /** PATCH /api/requests/:id: mensaje, estado o calificación. */
  async update(req: Request, res: Response) {
    const id = parseUuid(req.params.id);
    await limit(`requests:${req.user!.id}`, 100, 3600);
    const input = parseRequestUpdate(req.body);
    await RequestService.update(req.user!, id, input);
    res.json({ ok: true });
  },
};

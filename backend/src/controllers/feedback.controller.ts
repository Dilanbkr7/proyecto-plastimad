import type { Request, Response } from "express";
import { FeedbackService } from "../services/feedback.service.js";
import { limit } from "../services/rate-limit.service.js";
import { parseFeedback, parseFeedbackResponse } from "../utils/feedback-validation.js";
import { HttpError } from "../utils/http-error.js";
import { parseUuid } from "../utils/validation.js";

export const FeedbackController = {
  /** GET /api/feedback: todas (administrador) o las propias (cliente). */
  async list(req: Request, res: Response) {
    res.json({ feedback: await FeedbackService.list(req.user!) });
  },

  /** POST /api/feedback: registra una queja o sugerencia. */
  async create(req: Request, res: Response) {
    await limit(`feedback:${req.user!.id}`, 20, 3600);
    const input = parseFeedback(req.body);
    res.json({ feedback: await FeedbackService.create(req.user!, input) });
  },

  /** PATCH /api/feedback/:id: el administrador responde y cambia el estado. */
  async respond(req: Request, res: Response) {
    if (req.user!.role !== "administrator") throw new HttpError(403, "Operación no permitida.");
    const id = parseUuid(req.params.id);
    const input = parseFeedbackResponse(req.body);
    res.json({ feedback: await FeedbackService.respond(id, input) });
  },
};

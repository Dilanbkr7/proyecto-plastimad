import type { Request, Response } from "express";
import { AssistantService } from "../services/assistant.service.js";
import { limit } from "../services/rate-limit.service.js";
import { HttpError } from "../utils/http-error.js";
import { ValidationError } from "../utils/validation.js";

export const AssistantController = {
  /** POST /api/assistant: pregunta del asistente de la tienda (no requiere cuenta). */
  async reply(req: Request, res: Response) {
    const body = (req.body && typeof req.body === "object" ? req.body : null) as Record<string, unknown> | null;
    if (!body) throw new HttpError(400, "Solicitud inválida.");
    const message = typeof body.message === "string" ? body.message.trim() : "";
    const issues: string[] = [];
    if (message.length < 1 || message.length > 1000) issues.push("message: escribe una pregunta de hasta 1000 caracteres");
    if (body.product_id !== undefined && (typeof body.product_id !== "string" || body.product_id.length > 80))
      issues.push("product_id: producto no válido");
    if (issues.length) throw new ValidationError(issues);
    await limit(`public-assistant:${req.ip ?? "local"}`, 40, 3600);
    res.json(await AssistantService.reply({ message, product_id: body.product_id as string | undefined }));
  },
};

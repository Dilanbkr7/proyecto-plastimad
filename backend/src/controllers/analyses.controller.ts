import type { Request, Response } from "express";
import { AnalysisModel } from "../models/analysis.model.js";
import { HttpError } from "../utils/http-error.js";
import { imageInfo } from "../utils/image-info.js";
import { parseUuid } from "../utils/validation.js";

const viewerOf = (req: Request) => ({ admin: req.user!.role === "administrator", userId: req.user!.id });

export const AnalysesController = {
  /** GET /api/analyses/:id/image: imagen guardada (su dueño o el administrador). */
  async image(req: Request, res: Response) {
    const image = await AnalysisModel.image(parseUuid(req.params.id), viewerOf(req));
    if (!image) throw new HttpError(404, "Imagen no encontrada.");
    res.set({ "Content-Type": imageInfo(image)?.type ?? "application/octet-stream", "X-Content-Type-Options": "nosniff" });
    res.send(image);
  },
};

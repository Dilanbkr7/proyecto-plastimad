import type { NextFunction, Request, Response } from "express";
import { env } from "../config/env.js";
import { HttpError } from "../utils/http-error.js";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * Las operaciones que cambian datos solo se aceptan desde el frontend
 * configurado en APP_URL (protección contra solicitudes de otros sitios).
 */
export function checkOrigin(req: Request, _res: Response, next: NextFunction) {
  if (SAFE_METHODS.has(req.method)) return next();
  if (req.headers.origin !== env.appUrl)
    throw new HttpError(403, "Origen de la solicitud no permitido.");
  next();
}

/** Subida de foto o modelo 3D: el cuerpo es el archivo, no JSON. */
const MEDIA_UPLOAD = /^\/products\/[^/]+\/(model|image)$/;

/** Fotos del espacio para la personalización y la estimación: formulario multipart. */
const PHOTO_FORM = /^\/(personalization|analyses)$/;

/** Las operaciones que cambian datos deben enviar JSON (salvo subir archivos). */
export function requireJson(req: Request, _res: Response, next: NextFunction) {
  if (SAFE_METHODS.has(req.method) || req.method === "DELETE") return next();
  if (req.method === "PUT" && MEDIA_UPLOAD.test(req.path)) return next();
  if (req.method === "POST" && PHOTO_FORM.test(req.path)) return next();
  if (!req.headers["content-type"]?.includes("application/json"))
    throw new HttpError(415, "Se esperaba JSON.");
  next();
}

/** Las respuestas de la API son privadas y no se guardan en caché. */
export function noStore(_req: Request, res: Response, next: NextFunction) {
  res.set("Cache-Control", "private, no-store");
  next();
}

import type { NextFunction, Request, Response } from "express";
import { HttpError } from "../utils/http-error.js";

export function notFound() {
  throw new HttpError(404, "Ruta no encontrada.");
}

/** Convierte cualquier error en una respuesta JSON { error }. */
export function errorHandler(
  error: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
) {
  let status = 500;
  let message = "No se pudo completar la operación. Intenta de nuevo.";
  const code = typeof error === "object" && error ? (error as { code?: string; type?: string }) : {};
  if (error instanceof HttpError) {
    status = error.status;
    message = error.message;
  } else if (code.type === "entity.parse.failed") {
    status = 400;
    message = "Solicitud inválida.";
  } else if (code.type === "entity.too.large") {
    status = 413;
    message = "Solicitud demasiado grande.";
  } else if (code.code === "ER_DUP_ENTRY") {
    status = 409;
    message = "Ya existe un registro con esos datos.";
  } else {
    console.error("PLASTIMAD operation failed", {
      kind: error instanceof Error ? error.name : "unknown",
    });
  }
  res.status(status).set("Cache-Control", "no-store").json({ error: message });
}

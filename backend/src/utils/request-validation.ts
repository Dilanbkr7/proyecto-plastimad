import { HttpError } from "./http-error.js";
import { MESSAGE_MAX, RATING_MAX, RATING_MIN, isRequestStatus, type RequestStatus } from "./request-rules.js";
import { ValidationError } from "./validation.js";

export type RequestUpdate = {
  status?: RequestStatus;
  rating?: number;
  message: string;
  internal: boolean;
};

/** Valida el cuerpo de PATCH /api/requests/:id (mensaje, estado o calificación). */
export function parseRequestUpdate(input: unknown): RequestUpdate {
  if (!input || typeof input !== "object" || Array.isArray(input))
    throw new HttpError(400, "Solicitud inválida.");
  const body = input as Record<string, unknown>;
  const issues: string[] = [];
  const result: RequestUpdate = { message: "", internal: false };
  if (body.status !== undefined) {
    if (isRequestStatus(body.status)) result.status = body.status;
    else issues.push("status: estado no válido");
  }
  if (body.rating !== undefined) {
    const r = body.rating;
    if (typeof r === "number" && Number.isInteger(r) && r >= RATING_MIN && r <= RATING_MAX) result.rating = r;
    else issues.push(`rating: la calificación debe ser de ${RATING_MIN} a ${RATING_MAX}`);
  }
  if (body.message !== undefined) {
    if (typeof body.message !== "string") issues.push("message: debe ser texto");
    else {
      result.message = body.message.trim();
      if (result.message.length > MESSAGE_MAX)
        issues.push(`message: debe tener como máximo ${MESSAGE_MAX} caracteres`);
    }
  }
  if (body.internal !== undefined) {
    if (typeof body.internal !== "boolean") issues.push("internal: debe ser verdadero o falso");
    else result.internal = body.internal;
  }
  if (issues.length) throw new ValidationError(issues);
  return result;
}

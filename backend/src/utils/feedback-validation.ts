import type { FeedbackKind, FeedbackStatus } from "../types/feedback.js";
import { HttpError } from "./http-error.js";
import { FEEDBACK_MESSAGE_MAX, FEEDBACK_SUBJECT_MAX } from "./product-rules.js";
import { ValidationError } from "./validation.js";

const KINDS: FeedbackKind[] = ["complaint", "suggestion"];
/** Estados de atención: abierta o resuelta. */
const STATUSES: FeedbackStatus[] = ["open", "resolved"];
/** Largo máximo de la respuesta del equipo. */
export const FEEDBACK_RESPONSE_MAX = 3000;

function body(input: unknown) {
  if (!input || typeof input !== "object" || Array.isArray(input))
    throw new HttpError(400, "Solicitud inválida.");
  return input as Record<string, unknown>;
}

function text(value: unknown, field: string, min: number, max: number, issues: string[]) {
  const v = typeof value === "string" ? value.trim() : "";
  if (v.length < min) issues.push(`${field}: debe tener al menos ${min} caracteres`);
  else if (v.length > max) issues.push(`${field}: debe tener como máximo ${max} caracteres`);
  return v;
}

/** POST /api/feedback: tipo, asunto (3 a 20) y mensaje (10 a 30). */
export function parseFeedback(input: unknown) {
  const b = body(input);
  const issues: string[] = [];
  if (!KINDS.includes(b.kind as FeedbackKind)) issues.push("kind: elige queja o sugerencia");
  const subject = text(b.subject, "subject", 3, FEEDBACK_SUBJECT_MAX, issues);
  const message = text(b.message, "message", 10, FEEDBACK_MESSAGE_MAX, issues);
  if (issues.length) throw new ValidationError(issues);
  return { kind: b.kind as FeedbackKind, subject, message };
}

/** PATCH /api/feedback/:id: estado y respuesta del administrador. */
export function parseFeedbackResponse(input: unknown) {
  const b = body(input);
  const issues: string[] = [];
  if (!STATUSES.includes(b.status as FeedbackStatus)) issues.push("status: estado no válido");
  const response = text(b.response, "response", 3, FEEDBACK_RESPONSE_MAX, issues);
  if (issues.length) throw new ValidationError(issues);
  return { status: b.status as FeedbackStatus, response };
}

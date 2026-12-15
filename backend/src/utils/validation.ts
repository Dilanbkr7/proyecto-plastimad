import { HttpError } from "./http-error.js";

/** Nombre de cada campo tal como lo ve el cliente en los formularios. */
const FIELD_LABELS: Record<string, string> = {
  name: "Nombre",
  email: "Correo electrónico",
  password: "Contraseña",
  current_password: "Contraseña actual",
  phone: "Teléfono",
  company: "Empresa",
  description: "Descripción",
  category: "Categoría",
  price_cents: "Precio",
  colors: "Colores",
  sizes: "Medidas",
  model_url: "Modelo 3D",
  image_url: "Fotografía",
  active: "Estado",
  demo: "Exhibición",
  featured: "Destacado",
  length_cm: "Profundidad",
  width_cm: "Ancho",
  height_cm: "Alto",
  status: "Estado",
  rating: "Calificación",
  message: "Mensaje",
  internal: "Nota interna",
  subject: "Asunto",
  response: "Respuesta",
  kind: "Tipo de mensaje",
  token: "Enlace",
};

/** Cambia «email: …» por «Correo electrónico: …» para que el mensaje se entienda. */
export function readableIssue(issue: string) {
  const match = issue.match(/^([a-z_]+): (.*)$/);
  if (!match) return issue;
  const label = FIELD_LABELS[match[1]];
  return label ? `${label}: ${match[2]}` : issue;
}

/** Error de validación: responde 400 con los primeros problemas encontrados. */
export class ValidationError extends HttpError {
  constructor(issues: string[]) {
    super(400, `Revisa los campos: ${issues.slice(0, 3).map(readableIssue).join("; ")}`);
  }
}

type Body = Record<string, unknown>;

function asBody(value: unknown): Body {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new HttpError(400, "Solicitud inválida.");
  return value as Body;
}

function text(
  body: Body,
  field: string,
  min: number,
  max: number,
  issues: string[],
) {
  const raw = body[field] ?? (min === 0 ? "" : undefined);
  if (typeof raw !== "string") {
    issues.push(`${field}: es obligatorio`);
    return "";
  }
  const value = raw.trim();
  if (value.length < min) issues.push(`${field}: debe tener al menos ${min} caracteres`);
  else if (value.length > max) issues.push(`${field}: debe tener como máximo ${max} caracteres`);
  return value;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function email(body: Body, issues: string[]) {
  const raw = body.email;
  const value = typeof raw === "string" ? raw.trim().toLowerCase() : "";
  if (!EMAIL.test(value) || value.length > 200)
    issues.push("email: correo electrónico no válido");
  return value;
}

/** Largo mínimo de una contraseña nueva. */
export const PASSWORD_MIN = 8;

/** Contraseña nueva: 8 a 128 caracteres (sin recortar espacios). */
function newPassword(body: Body, field: string, issues: string[]) {
  const value = body[field];
  if (typeof value !== "string" || value.length < PASSWORD_MIN)
    issues.push(`${field}: La contraseña debe tener al menos ${PASSWORD_MIN} caracteres.`);
  else if (value.length > 128)
    issues.push(`${field}: debe tener como máximo 128 caracteres`);
  return typeof value === "string" ? value : "";
}

/** Contraseña ya existente: solo se exige que no esté vacía. */
function anyPassword(body: Body, field: string, issues: string[]) {
  const value = body[field];
  if (typeof value !== "string" || value.length < 1 || value.length > 128)
    issues.push(`${field}: es obligatorio`);
  return typeof value === "string" ? value : "";
}

function done<T>(issues: string[], value: T): T {
  if (issues.length) throw new ValidationError(issues);
  return value;
}

export function parseRegistration(input: unknown) {
  const body = asBody(input);
  const issues: string[] = [];
  return done(issues, {
    name: text(body, "name", 2, 100, issues),
    email: email(body, issues),
    password: newPassword(body, "password", issues),
  });
}

export function parseLogin(input: unknown) {
  const body = asBody(input);
  const issues: string[] = [];
  return done(issues, {
    email: email(body, issues),
    password: anyPassword(body, "password", issues),
  });
}

/** Teléfono del perfil: opcional, pero si se escribe debe tener 10 dígitos. */
function phone(body: Body, issues: string[]) {
  const value = text(body, "phone", 0, 10, issues);
  if (value && !/^\d{10}$/.test(value)) issues.push("phone: debe tener 10 dígitos, solo números");
  return value;
}

export function parseProfile(input: unknown) {
  const body = asBody(input);
  const issues: string[] = [];
  return done(issues, {
    name: text(body, "name", 2, 100, issues),
    phone: phone(body, issues),
    company: text(body, "company", 0, 120, issues),
  });
}

export function parsePasswordChange(input: unknown) {
  const body = asBody(input);
  const issues: string[] = [];
  return done(issues, {
    current: anyPassword(body, "current", issues),
    password: newPassword(body, "password", issues),
  });
}

export function parseUserUpdate(input: unknown) {
  const body = asBody(input);
  const issues: string[] = [];
  const name = text(body, "name", 2, 100, issues);
  if (typeof body.active !== "boolean") issues.push("active: debe ser verdadero o falso");
  return done(issues, { name, active: body.active === true });
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function parseUuid(value: unknown) {
  if (typeof value !== "string" || !UUID.test(value))
    throw new ValidationError(["id: identificador no válido"]);
  return value;
}

export function parseForgot(input: unknown) {
  const body = asBody(input);
  const issues: string[] = [];
  return done(issues, { email: email(body, issues) });
}

export function parseReset(input: unknown) {
  const body = asBody(input);
  const issues: string[] = [];
  const value = body.token;
  if (typeof value !== "string" || !/^[a-f0-9]{64}$/.test(value))
    issues.push("token: enlace no válido");
  return done(issues, {
    token: typeof value === "string" ? value : "",
    password: newPassword(body, "password", issues),
  });
}

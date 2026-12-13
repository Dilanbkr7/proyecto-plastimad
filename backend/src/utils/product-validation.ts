import type { MediaKind, ProductInput } from "../types/product.js";
import { HttpError } from "./http-error.js";
import {
  CATEGORY_MAX,
  DESCRIPTION_MAX,
  DESCRIPTION_MIN,
  NAME_MAX,
  NAME_MIN,
  PLANTER_COLOR_NAMES,
  PRICE_MAX_CENTS,
  categoryProblem,
  descriptionProblem,
  nameProblem,
  tidy,
} from "./product-rules.js";
import { ValidationError } from "./validation.js";

/** Direcciones de fotos y modelos subidos desde el panel. */
export const uploadedMedia = (kind: MediaKind) =>
  new RegExp(
    `^/api/products/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/${kind}\\?v=\\d{1,16}$`,
  );
const MODEL_FILE = /^\/models\/[a-zA-Z0-9_\-/]+\.glb$/;
const IMAGE_FILE = /^\/images\/[a-zA-Z0-9_\-/]+\.(webp|png|jpe?g)$/;

const textList = (value: unknown) =>
  Array.isArray(value) &&
  value.length >= 1 &&
  value.length <= 20 &&
  value.every((v) => typeof v === "string" && v.trim().length >= 1 && v.trim().length <= 30);

function measure(value: unknown, field: string, issues: string[]) {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value !== "number" || !(value > 0) || value > 1000) {
    issues.push(`${field}: debe ser un número mayor que 0 y hasta 1000`);
    return null;
  }
  return value;
}

/** Valida un producto como lo hace el original: primero las reglas de texto, luego el resto. */
export function parseProduct(input: unknown): ProductInput {
  if (!input || typeof input !== "object" || Array.isArray(input))
    throw new HttpError(400, "Solicitud inválida.");
  const body = input as Record<string, unknown>;
  for (const [field, check] of [
    ["name", nameProblem],
    ["description", descriptionProblem],
    ["category", categoryProblem],
  ] as const) {
    const value = body[field];
    const problem = check(typeof value === "string" ? value : "");
    if (problem) throw new HttpError(400, problem);
  }
  const issues: string[] = [];
  const name = tidy(String(body.name));
  const description = tidy(String(body.description));
  const category = tidy(String(body.category));
  if (name.length < NAME_MIN || name.length > NAME_MAX) issues.push("name: longitud no válida");
  if (description.length < DESCRIPTION_MIN || description.length > DESCRIPTION_MAX)
    issues.push("description: longitud no válida");
  if (category.length < 2 || category.length > CATEGORY_MAX) issues.push("category: longitud no válida");
  const price = body.price_cents;
  if (typeof price !== "number" || !Number.isInteger(price) || price < 1)
    issues.push("price_cents: debe ser un número entero mayor que 0");
  else if (price > PRICE_MAX_CENTS) issues.push("price_cents: El precio máximo es $300.");
  if (!textList(body.colors)) issues.push("colors: elige entre 1 y 20 colores");
  else if (!(body.colors as string[]).every((c) => PLANTER_COLOR_NAMES.includes(c.trim())))
    issues.push(`colors: usa solo ${PLANTER_COLOR_NAMES.join(", ")}`);
  if (!textList(body.sizes)) issues.push("sizes: indica el tamaño");
  const model = body.model_url ?? "";
  if (typeof model !== "string" || !(model === "" || MODEL_FILE.test(model) || uploadedMedia("model").test(model)))
    issues.push("model_url: dirección no válida");
  const image = body.image_url ?? "";
  if (typeof image !== "string" || !(image === "" || IMAGE_FILE.test(image) || uploadedMedia("image").test(image)))
    issues.push("image_url: dirección no válida");
  if (typeof body.active !== "boolean") issues.push("active: debe ser verdadero o falso");
  if (typeof body.demo !== "boolean") issues.push("demo: debe ser verdadero o falso");
  if (body.featured !== undefined && typeof body.featured !== "boolean")
    issues.push("featured: debe ser verdadero o falso");
  const length_cm = measure(body.length_cm, "length_cm", issues);
  const width_cm = measure(body.width_cm, "width_cm", issues);
  const height_cm = measure(body.height_cm, "height_cm", issues);
  if (issues.length) throw new ValidationError(issues);
  return {
    name,
    description,
    category,
    price_cents: price as number,
    colors: (body.colors as string[]).map((c) => c.trim()),
    sizes: (body.sizes as string[]).map((s) => s.trim()),
    model_url: model as string,
    image_url: image as string,
    active: body.active as boolean,
    demo: body.demo as boolean,
    featured: body.featured === true,
    length_cm,
    width_cm,
    height_cm,
  };
}

/** GLB 2.0: firma "glTF", versión 2 y un tamaño declarado que coincide. */
export function isGlb(bytes: Uint8Array) {
  if (bytes.byteLength < 20) return false;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return (
    view.getUint32(0, true) === 0x46546c67 &&
    view.getUint32(4, true) === 2 &&
    view.getUint32(8, true) === bytes.byteLength &&
    view.getUint32(16, true) === 0x4e4f534a
  );
}

/** Reconoce JPG, PNG y WebP por sus primeros bytes (no por la extensión). */
export function imageType(bytes: Uint8Array): string | null {
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47)
    return "image/png";
  const ascii = (from: number, to: number) => String.fromCharCode(...bytes.subarray(from, to));
  if (bytes.byteLength > 12 && ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return "image/webp";
  return null;
}

import { randomInt } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { env } from "../config/env.js";
import { HttpError } from "../utils/http-error.js";
import { imageInfo } from "../utils/image-info.js";
import {
  personalizationColors,
  type CatalogSelection,
  type PersonalizationCandidate,
} from "../utils/personalization-rules.js";
import { GradioSpace, providerFailure } from "./gradio.js";

export const defaultEditSpace = "https://lpx55-qwen-image-edit-2511-turbo-lightning.hf.space";

/** Space de edición de imágenes (Qwen Image Edit) con el token de Hugging Face. */
export function hfEditor(transport: typeof fetch = fetch) {
  return new GradioSpace(env.hf.imageSpace() || defaultEditSpace, env.hf.token(), transport);
}

/** Instrucción para el editor: una sola maceta del catálogo, sin cambiar el resto de la foto. */
export function editPrompt(selection: CatalogSelection, candidates: PersonalizationCandidate[]) {
  const candidate = candidates.find((c) => c.product.id === selection.product_id)!;
  const ref = candidate.references.find((r) => r.color === selection.color)!;
  const hex = personalizationColors.find((c) => c.name === selection.color)?.hex;
  return `Edit IMAGE 1, the customer's actual outdoor space. Preserve its camera viewpoint, architecture, landscape, furniture, perspective and lighting. Add exactly ONE PLASTIMAD ${candidate.product.name} planter from IMAGE 2 in a visually suitable free area, on the ground, without blocking access. IMAGE 2 is the original product reference (${ref.source_color || selection.color}); preserve the exact planter shape, opening, base, silhouette and surface details. The color ${selection.color} (${hex || selection.color}) applies ONLY to the planter material and to nothing else: keep every other pixel of IMAGE 1 (walls, floor, plants, sky, furniture, shadows, white balance) exactly as in the customer's photo, with no color cast, tint or filter over the background. Integrate realistic perspective, scale, contact shadow and matching light. Do not redesign the product, add other planters, labels, logos, prices, borders or text. This is an illustrative product placement, not a measured installation plan.`;
}

/** Valida una foto ya preparada en el navegador (JPG, PNG o WebP). */
export function checkPhoto(bytes: Uint8Array, message: string) {
  const info = imageInfo(bytes);
  if (!info) throw new HttpError(400, message);
  return info;
}

/** Foto de referencia de la maceta, desde la carpeta public del frontend. */
export async function referencePhoto(imageUrl: string) {
  if (!/^\/images\/[a-zA-Z0-9_\-/]+\.(webp|png|jpe?g)$/.test(imageUrl) || imageUrl.includes(".."))
    throw new HttpError(409, "El producto necesita una fotografía local de referencia válida.");
  try {
    return new Uint8Array(await readFile(path.join(env.publicDir(), imageUrl)));
  } catch {
    throw new HttpError(409, "El producto necesita una fotografía local de referencia válida.");
  }
}

/** Envía la foto y la maceta al editor; devuelve el identificador del trabajo en Hugging Face. */
export async function startEdit(
  image: Uint8Array,
  selection: CatalogSelection,
  candidates: PersonalizationCandidate[],
  editor = hfEditor(),
) {
  const ref = candidates
    .find((c) => c.product.id === selection.product_id)
    ?.references.find((r) => r.color === selection.color);
  if (!ref) throw new HttpError(409, "El producto necesita una fotografía local de referencia válida.");
  const reference = await referencePhoto(ref.image_url);
  const photo = checkPhoto(image, "No pudimos abrir la fotografía. Usa JPG, PNG o WebP de hasta 4 MB.");
  const referenceType = checkPhoto(reference, "El producto necesita una fotografía local de referencia válida.").type;
  const turbo = editor.origin === defaultEditSpace;
  const fast = turbo || editor.origin === "https://linoyts-qwen-image-edit-2511-fast.hf.space";
  const ratio = photo.width / photo.height;
  const outputWidth = ratio >= 1 ? 768 : Math.max(256, Math.round((768 * ratio) / 16) * 16);
  const outputHeight = ratio >= 1 ? Math.max(256, Math.round(768 / ratio / 16) * 16) : 768;
  const extension = (type: string) => type.split("/")[1].replace("jpeg", "jpg");
  const [space, product] = await Promise.all([
    editor.upload(image, `espacio.${extension(photo.type)}`, photo.type),
    editor.upload(reference, `maceta-original.${extension(referenceType)}`, referenceType),
  ]);
  // Parámetros de /infer según /gradio_api/info del Space. El modo turbo pide
  // además un conteo de salidas y dos estados ocultos.
  return editor.submit("infer", [
    [
      { image: space, caption: "Customer space" },
      { image: product, caption: "Exact product reference" },
    ],
    editPrompt(selection, candidates),
    randomInt(2147483647),
    false,
    fast ? 1 : 4,
    fast ? 4 : 28,
    outputHeight,
    outputWidth,
    false,
    ...(turbo ? [1, null, null] : []),
  ]);
}

/** Descarga la imagen generada y comprueba que sea una imagen válida. */
export async function finishEdit(data: unknown[], editor = hfEditor()) {
  const gallery = data[0];
  if (!Array.isArray(gallery) || !gallery[0]?.image) throw providerFailure("");
  const bytes = await editor.download(gallery[0].image);
  if (!imageInfo(bytes)) throw providerFailure("");
  return bytes;
}

import { request as apiRequest } from "./api";
import type {
  CatalogSelection,
  ColorPreference,
  PersonalizationCatalog,
  PersonalizationProposal,
} from "./personalization-rules";

export type PersonalizationCapabilities = {
  available: boolean;
  simulated?: boolean;
  message: string;
  catalog: PersonalizationCatalog;
};
export type PersonalizationRequest = {
  photo: File;
  preference: ColorPreference;
  excludedProducts?: string[];
  consent: boolean;
};
export type PersonalizationResponse =
  | { status: "unavailable"; message: string }
  | { status: "pending"; id: string; message: string }
  | { status: "ready"; proposal: PersonalizationProposal };
export type { CatalogSelection, PersonalizationProposal };

/** Lado máximo de la copia que se envía (como el original: 960 px). */
const PHOTO_SIDE = 960;

/**
 * Copia optimizada de la foto, hecha en el navegador: respeta la orientación
 * de la cámara, la reduce a 960 px como máximo y la guarda en WebP (o JPG si
 * el navegador no puede crear WebP). Así el servidor no necesita librerías de imágenes.
 */
export async function preparePhoto(file: File): Promise<File> {
  if (typeof createImageBitmap !== "function") return file;
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new Error("No pudimos abrir esa imagen. Prueba con otra fotografía.");
  }
  const scale = Math.min(1, PHOTO_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext("2d");
  if (!context) return file;
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const encode = (type: string, quality: number) =>
    new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));
  let blob = await encode("image/webp", 0.85);
  if (!blob || blob.type !== "image/webp") blob = await encode("image/jpeg", 0.9);
  if (!blob) return file;
  return new File([blob], blob.type === "image/webp" ? "espacio.webp" : "espacio.jpg", { type: blob.type });
}

/** Envía la foto y consulta cada 1,8 s hasta que la propuesta esté lista. */
export async function generatePersonalization(
  request: PersonalizationRequest,
  capabilities: PersonalizationCapabilities,
  options: { signal?: AbortSignal; onProgress?: (message: string) => void } = {},
): Promise<PersonalizationResponse> {
  if (!capabilities.available) return { status: "unavailable", message: capabilities.message };
  const body = new FormData();
  body.set("image", await preparePhoto(request.photo));
  body.set("preference", JSON.stringify(request.preference));
  body.set("excluded", JSON.stringify(request.excludedProducts || []));
  body.set("consent", String(request.consent));
  const signal = AbortSignal.any([AbortSignal.timeout(12 * 60 * 1000), ...(options.signal ? [options.signal] : [])]);
  async function call(url: string, init?: RequestInit): Promise<PersonalizationResponse> {
    const { response, data } = await apiRequest<PersonalizationResponse & { error?: string }>(`/api/${url}`, {
      ...init,
      signal,
      cache: "no-store",
    });
    if (!response.ok) throw new Error(data.error || "No se pudo completar la propuesta.");
    return data;
  }
  let response = await call("personalization", { method: "POST", body });
  while (response.status === "pending") {
    options.onProgress?.(response.message);
    const id = response.id;
    await new Promise<void>((resolve, reject) => {
      if (signal.aborted) return reject(signal.reason);
      const done = () => {
        signal.removeEventListener("abort", abort);
        resolve();
      };
      const timer = setTimeout(done, 1800);
      const abort = () => {
        clearTimeout(timer);
        reject(signal.reason);
      };
      signal.addEventListener("abort", abort, { once: true });
    });
    response = await call(`personalization/${encodeURIComponent(id)}`);
  }
  return response;
}

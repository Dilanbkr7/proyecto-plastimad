import type { Request } from "express";
import { HttpError } from "./http-error.js";

/** Lee un formulario multipart (ya recibido como bytes) con la API estándar de Node. */
export async function readForm(req: Request, tooLarge: string) {
  const type = req.headers["content-type"] ?? "";
  if (!type.startsWith("multipart/form-data") || !Buffer.isBuffer(req.body))
    throw new HttpError(415, "Sube una fotografía mediante el formulario.");
  if (req.body.length > 4_500_000) throw new HttpError(413, tooLarge);
  try {
    return await new Response(new Uint8Array(req.body), { headers: { "Content-Type": type } }).formData();
  } catch {
    throw new HttpError(400, "No se pudo leer el formulario.");
  }
}

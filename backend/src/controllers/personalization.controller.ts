import type { Request, Response } from "express";
import { secureCookies } from "../config/env.js";
import { PersonalizationService } from "../services/personalization.service.js";
import { readCookie } from "../utils/cookies.js";
import { HttpError } from "../utils/http-error.js";
import { readForm } from "../utils/multipart.js";
import { personalizationColors, photoIssue, type ColorPreference } from "../utils/personalization-rules.js";
import { digest, token } from "../utils/security.js";
import { parseUuid } from "../utils/validation.js";
import { imageInfo } from "../utils/image-info.js";

const COOKIE = "plastimad_personalization";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Identifica a quien personaliza (sin cuenta) con una cookie de 24 horas. */
export function personalizationOwner(req: Request, res?: Response) {
  let value = readCookie(req, COOKIE);
  if (!value || !/^[a-f0-9]{64}$/.test(value)) {
    if (!res) return null;
    value = token();
    res.cookie(COOKIE, value, { httpOnly: true, sameSite: "lax", secure: secureCookies(), path: "/", maxAge: 86400000 });
  }
  return digest(value);
}

function requireOwner(req: Request) {
  const owner = personalizationOwner(req);
  if (!owner) throw new HttpError(404, "Propuesta no encontrada o sesión de personalización caducada.");
  return owner;
}

function parsePreferences(form: FormData) {
  try {
    const preference = JSON.parse(String(form.get("preference"))) as ColorPreference;
    const excluded = JSON.parse(String(form.get("excluded") || "[]")) as unknown;
    const validProduct = preference?.product_id === undefined || UUID.test(String(preference.product_id));
    const validPreference =
      validProduct &&
      (preference?.mode === "auto" ||
        (preference?.mode === "selected" && personalizationColors.some((c) => c.name === preference.color)));
    if (
      !validPreference ||
      !Array.isArray(excluded) ||
      excluded.length > 6 ||
      !excluded.every((id) => typeof id === "string" && UUID.test(id))
    )
      throw new Error();
    return {
      preference: (preference.mode === "auto"
        ? { mode: "auto", ...(preference.product_id ? { product_id: preference.product_id } : {}) }
        : {
            mode: "selected",
            color: preference.color,
            ...(preference.product_id ? { product_id: preference.product_id } : {}),
          }) as ColorPreference,
      excluded: excluded as string[],
    };
  } catch {
    throw new HttpError(400, "Revisa la maceta y el color seleccionados y vuelve a intentar.");
  }
}

export const PersonalizationController = {
  /** GET /api/personalization: si está disponible, macetas y colores. */
  async capabilities(_req: Request, res: Response) {
    res.json(await PersonalizationService.capabilities());
  },

  /** POST /api/personalization: foto del espacio (multipart), color y macetas ya probadas. */
  async submit(req: Request, res: Response) {
    const form = await readForm(req, "La fotografía debe pesar menos de 4 MB.");
    if (form.get("consent") !== "true")
      throw new HttpError(400, "Autoriza a PLASTIMAD a usar tu foto para generar la propuesta.");
    const photo = form.get("image");
    if (!(photo instanceof File) || photoIssue(photo))
      throw new HttpError(400, "Usa una foto JPG, PNG o WebP de hasta 4 MB.");
    const bytes = new Uint8Array(await photo.arrayBuffer());
    if (imageInfo(bytes)?.type !== photo.type)
      throw new HttpError(400, "No pudimos abrir la fotografía. Usa JPG, PNG o WebP de hasta 4 MB.");
    const { preference, excluded } = parsePreferences(form);
    const owner = personalizationOwner(req, res)!;
    res.json(await PersonalizationService.submit(owner, { photo: bytes, preference, excluded }));
  },

  /** GET /api/personalization/:id: estado de la propuesta. */
  async poll(req: Request, res: Response) {
    const id = parseUuid(req.params.id);
    res.json(await PersonalizationService.poll(id, requireOwner(req)));
  },

  /** GET /api/personalization/:id/image: imagen de la propuesta (solo para su dueño). */
  async image(req: Request, res: Response) {
    const id = parseUuid(req.params.id);
    const image = await PersonalizationService.image(id, requireOwner(req));
    res.set({ "Content-Type": imageInfo(image)?.type ?? "application/octet-stream", "X-Content-Type-Options": "nosniff" });
    res.send(image);
  },
};

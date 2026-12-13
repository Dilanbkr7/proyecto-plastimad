import { RateLimitModel } from "../models/rate-limit.model.js";
import { HttpError } from "../utils/http-error.js";
import { digest } from "../utils/security.js";

/** Permite como máximo `maximum` intentos por clave cada `seconds` segundos. */
export async function limit(key: string, maximum: number, seconds: number) {
  const attempts = await RateLimitModel.hit(digest(key), seconds);
  if (attempts > maximum)
    throw new HttpError(
      429,
      "Has realizado varios intentos. Espera unos minutos antes de volver a intentar.",
    );
}

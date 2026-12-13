import type { Request, Response } from "express";
import { secureCookies } from "../config/env.js";

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

/** Con HTTPS se usa el prefijo __Host-, que el navegador protege más. */
export const sessionCookieName = () =>
  secureCookies() ? "__Host-plastimad_session" : "plastimad_session";

/** Lee una cookie del encabezado Cookie sin librerías adicionales. */
export function readCookie(req: Request, name: string): string | undefined {
  const header = req.headers.cookie;
  if (!header) return undefined;
  for (const part of header.split(";")) {
    const index = part.indexOf("=");
    if (index < 0) continue;
    if (part.slice(0, index).trim() === name)
      return decodeURIComponent(part.slice(index + 1).trim());
  }
  return undefined;
}

const options = () => ({
  httpOnly: true,
  secure: secureCookies(),
  sameSite: "lax" as const,
  path: "/",
});

export function setSessionCookie(res: Response, value: string) {
  res.cookie(sessionCookieName(), value, { ...options(), maxAge: SEVEN_DAYS_MS });
}

export function clearSessionCookie(res: Response) {
  res.clearCookie(sessionCookieName(), options());
}

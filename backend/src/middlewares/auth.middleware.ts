import type { NextFunction, Request, Response } from "express";
import { AuthService } from "../services/auth.service.js";
import type { Role } from "../types/user.js";
import { readCookie, sessionCookieName } from "../utils/cookies.js";
import { HttpError } from "../utils/http-error.js";

/** Carga el usuario de la cookie de sesión (o null) en req.user. */
export async function loadUser(req: Request, _res: Response, next: NextFunction) {
  req.user = await AuthService.currentUser(readCookie(req, sessionCookieName()));
  next();
}

/** Exige una sesión iniciada y, si se indica, un rol concreto. */
export function requireUser(role?: Role) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) throw new HttpError(401, "Inicia sesión para continuar.");
    if (role && req.user.role !== role)
      throw new HttpError(403, "No tienes permiso para esta operación.");
    next();
  };
}

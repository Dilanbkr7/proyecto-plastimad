import type { Request, Response } from "express";
import { AuthService } from "../services/auth.service.js";
import { assertEmailAvailable } from "../services/mail.service.js";
import { limit } from "../services/rate-limit.service.js";
import {
  clearSessionCookie,
  readCookie,
  sessionCookieName,
  setSessionCookie,
} from "../utils/cookies.js";
import {
  parseForgot,
  parseLogin,
  parsePasswordChange,
  parseProfile,
  parseRegistration,
  parseReset,
} from "../utils/validation.js";

const clientIp = (req: Request) => req.ip || "unknown";

async function closeCurrentSession(req: Request, res: Response) {
  await AuthService.endSession(readCookie(req, sessionCookieName()));
  clearSessionCookie(res);
}

export const AuthController = {
  /** GET /api/auth/session: usuario actual o null. */
  session(req: Request, res: Response) {
    res.json({ user: req.user ?? null });
  },

  /** POST /api/auth/register: crea un cliente e inicia su sesión. */
  async register(req: Request, res: Response) {
    await limit(`register:${clientIp(req)}`, 10, 3600);
    const input = parseRegistration(req.body);
    const user = await AuthService.createUser(input);
    setSessionCookie(res, await AuthService.startSession(user.id));
    res.json({ user });
  },

  /** POST /api/auth/login */
  async login(req: Request, res: Response) {
    const input = parseLogin(req.body);
    await limit(`login-ip:${clientIp(req)}`, 60, 900);
    await limit(`login:${input.email}`, 10, 900);
    const user = await AuthService.authenticate(input.email, input.password);
    await AuthService.endSession(readCookie(req, sessionCookieName()));
    setSessionCookie(res, await AuthService.startSession(user.id));
    res.json({
      user: { id: user.id, name: user.name, role: user.role, email: user.email },
    });
  },

  /** POST /api/auth/logout */
  async logout(req: Request, res: Response) {
    await closeCurrentSession(req, res);
    res.json({ ok: true });
  },

  /** POST /api/auth/forgot: avisa si el correo no tiene cuenta; si la tiene, envía el enlace. */
  async forgot(req: Request, res: Response) {
    const input = parseForgot(req.body);
    await limit(`forgot:${clientIp(req)}`, 10, 3600);
    assertEmailAvailable();
    await AuthService.requestReset(input.email);
    res.json({
      message:
        "Te enviamos un enlace a tu correo para crear una nueva contraseña.",
    });
  },

  /** POST /api/auth/reset: nueva contraseña con el enlace del correo. */
  async reset(req: Request, res: Response) {
    const input = parseReset(req.body);
    await limit(`reset:${clientIp(req)}`, 20, 3600);
    await AuthService.resetPassword(input.token, input.password);
    await closeCurrentSession(req, res);
    res.json({ message: "Contraseña actualizada. Inicia sesión de nuevo." });
  },

  /** POST /api/auth/profile: el nombre (teléfono y empresa se conservan si no se envían). */
  async profile(req: Request, res: Response) {
    const input = parseProfile(req.body);
    const body = (req.body ?? {}) as Record<string, unknown>;
    const user = await AuthService.updateProfile(req.user!.id, {
      name: input.name,
      phone: "phone" in body ? input.phone : (req.user!.phone ?? ""),
      company: "company" in body ? input.company : (req.user!.company ?? ""),
    });
    res.json({ user });
  },

  /** POST /api/auth/password: exige la contraseña actual y cierra las sesiones. */
  async password(req: Request, res: Response) {
    const user = req.user!;
    await limit(`password:${user.id}`, 10, 900);
    const input = parsePasswordChange(req.body);
    await AuthService.authenticate(user.email, input.current);
    await AuthService.changePassword(user.id, input.password);
    await closeCurrentSession(req, res);
    res.json({ ok: true });
  },
};

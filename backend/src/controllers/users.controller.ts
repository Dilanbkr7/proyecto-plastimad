import type { Request, Response } from "express";
import { UserService } from "../services/user.service.js";
import { parseUserUpdate, parseUuid } from "../utils/validation.js";

export const UsersController = {
  /** GET /api/users: cuentas con fecha de registro y último acceso. */
  async list(_req: Request, res: Response) {
    res.json({ users: await UserService.list() });
  },

  /** PATCH /api/users/:id: cambia el nombre o activa/desactiva la cuenta. */
  async update(req: Request, res: Response) {
    const id = parseUuid(req.params.id);
    const input = parseUserUpdate(req.body);
    await UserService.update(req.user!, id, input);
    res.json({ ok: true });
  },
};

import { transaction } from "../config/db.js";
import { AuditModel } from "../models/audit.model.js";
import { SessionModel } from "../models/session.model.js";
import { UserModel } from "../models/user.model.js";
import type { User } from "../types/user.js";
import { HttpError } from "../utils/http-error.js";

export const UserService = {
  list: () => UserModel.listWithLastLogin(),

  /** El administrador cambia el nombre o activa/desactiva una cuenta. */
  async update(actor: User, id: string, input: { name: string; active: boolean }) {
    await transaction(async (db) => {
      const target = await UserModel.findByIdForUpdate(id, db);
      if (!target) throw new HttpError(404, "Usuario no encontrado.");
      if (target.role === "administrator" && !input.active)
        throw new HttpError(400, "La cuenta del administrador no se puede desactivar.");
      await UserModel.updateNameAndActive(id, input, db);
      // Una cuenta desactivada pierde sus sesiones abiertas.
      if (!input.active) await SessionModel.deleteAllForUser(id, db);
      const action =
        target.active === input.active
          ? "user.update"
          : input.active
            ? "user.activate"
            : "user.deactivate";
      await AuditModel.record(action, actor.id, id, db);
    });
  },
};

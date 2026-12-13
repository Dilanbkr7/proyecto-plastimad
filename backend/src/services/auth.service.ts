import { randomUUID } from "node:crypto";
import { transaction } from "../config/db.js";
import { AuditModel } from "../models/audit.model.js";
import { ResetTokenModel } from "../models/reset-token.model.js";
import { env } from "../config/env.js";
import { sendRecovery } from "./mail.service.js";
import { SessionModel } from "../models/session.model.js";
import { UserModel } from "../models/user.model.js";
import { DISABLED_ACCOUNT_MESSAGE, type Role, type User } from "../types/user.js";
import { HttpError } from "../utils/http-error.js";
import {
  digest,
  DUMMY_HASH,
  hashPassword,
  token,
  verifyPassword,
} from "../utils/security.js";

const TOKEN_FORMAT = /^[a-f0-9]{64}$/;

export const AuthService = {
  /** Crea la cuenta y registra "user.created" en la misma transacción. */
  async createUser(
    input: { name: string; email: string; password: string },
    role: Role = "customer",
  ): Promise<User> {
    const passwordHash = await hashPassword(input.password);
    const id = randomUUID();
    return transaction(async (db) => {
      try {
        await UserModel.create({ id, name: input.name, email: input.email, passwordHash, role }, db);
      } catch (error) {
        if ((error as { code?: string }).code === "ER_DUP_ENTRY")
          throw new HttpError(409, "Ya existe una cuenta con este correo. Inicia sesión o recupera tu contraseña.");
        throw error;
      }
      await AuditModel.record("user.created", id, id, db);
      const user = await UserModel.findById(id, db);
      if (!user) throw new HttpError(500, "No se pudo crear la cuenta.");
      return user;
    });
  },

  /** Comprueba correo y contraseña. El mensaje no revela si el correo existe. */
  async authenticate(email: string, password: string) {
    const user = await UserModel.findByEmailWithHash(email);
    const valid = await verifyPassword(password, user?.password_hash || DUMMY_HASH);
    if (!user || !valid) throw new HttpError(401, "Correo o contraseña incorrectos.");
    // Solo se avisa de la desactivación cuando la contraseña es correcta.
    if (!user.active) throw new HttpError(403, DISABLED_ACCOUNT_MESSAGE);
    const { password_hash: _hidden, ...publicUser } = user;
    return publicUser as User;
  },

  /** Abre una sesión, registra "auth.login" y devuelve el token para la cookie. */
  async startSession(userId: string) {
    const value = token();
    await transaction(async (db) => {
      await SessionModel.create(digest(value), userId, db);
      await AuditModel.record("auth.login", userId, userId, db);
    });
    return value;
  },

  async endSession(value: string | undefined) {
    if (value) await SessionModel.delete(digest(value));
  },

  async currentUser(value: string | undefined): Promise<User | null> {
    if (!value || !TOKEN_FORMAT.test(value)) return null;
    return SessionModel.findUser(digest(value));
  },

  /** Cambia la contraseña y cierra todas las sesiones del usuario. */
  async changePassword(userId: string, password: string) {
    const passwordHash = await hashPassword(password);
    await transaction(async (db) => {
      await UserModel.updatePassword(userId, passwordHash, db);
      await SessionModel.deleteAllForUser(userId, db);
      await ResetTokenModel.deleteAllForUser(userId, db);
    });
  },

  /** Envía el enlace de recuperación; avisa si no hay una cuenta activa con ese correo. */
  async requestReset(email: string) {
    const user = await UserModel.findActiveByEmail(email);
    if (!user) throw new HttpError(404, "No hay una cuenta registrada con ese correo.");
    const value = token();
    await ResetTokenModel.create(digest(value), user.id);
    await sendRecovery(user.email, `${env.appUrl}/restablecer?token=${value}`);
  },

  /** Usa el enlace una sola vez, cambia la contraseña y cierra las sesiones. */
  async resetPassword(value: string, password: string) {
    const passwordHash = await hashPassword(password);
    await transaction(async (db) => {
      const userId = await ResetTokenModel.consume(digest(value), db);
      if (!userId) throw new HttpError(400, "El enlace no es válido o ha caducado.");
      await UserModel.updatePassword(userId, passwordHash, db);
      await SessionModel.deleteAllForUser(userId, db);
      await ResetTokenModel.deleteAllForUser(userId, db);
      await AuditModel.record("password.reset", userId, null, db);
    });
  },

  async updateProfile(userId: string, data: { name: string; phone: string; company: string }) {
    await UserModel.updateProfile(userId, data);
    return UserModel.findById(userId);
  },
};

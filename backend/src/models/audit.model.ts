import { randomUUID } from "node:crypto";
import { getPool, type Db } from "../config/db.js";

/** Registro de actividad: user.created, auth.login, user.deactivate... */
export const AuditModel = {
  async record(
    action: string,
    actorId: string | null,
    targetId: string | null,
    db: Db = getPool(),
  ) {
    await db.query(
      "INSERT INTO audit (id, actor_id, action, target_id) VALUES (?, ?, ?, ?)",
      [randomUUID(), actorId, action, targetId],
    );
  },
};

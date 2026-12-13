import { randomUUID } from "node:crypto";
import { FeedbackModel } from "../models/feedback.model.js";
import type { FeedbackKind, FeedbackStatus } from "../types/feedback.js";
import type { User } from "../types/user.js";
import { HttpError } from "../utils/http-error.js";

export const FeedbackService = {
  list(user: User) {
    return FeedbackModel.list({ admin: user.role === "administrator", userId: user.id });
  },

  async create(user: User, input: { kind: FeedbackKind; subject: string; message: string }) {
    const id = randomUUID();
    await FeedbackModel.create({ id, user_id: user.id, ...input });
    return FeedbackModel.findById(id);
  },

  /** Una queja o sugerencia resuelta queda cerrada y ya no se modifica. */
  async respond(id: string, input: { status: FeedbackStatus; response: string }) {
    if (!(await FeedbackModel.respond(id, input.status, input.response))) {
      throw (await FeedbackModel.findById(id))
        ? new HttpError(409, "Este mensaje ya está resuelto y no se puede modificar.")
        : new HttpError(404, "Mensaje no encontrado.");
    }
    return FeedbackModel.findById(id);
  },
};

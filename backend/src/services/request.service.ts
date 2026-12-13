import { transaction } from "../config/db.js";
import { RequestEventModel } from "../models/request-event.model.js";
import { RequestModel } from "../models/request.model.js";
import type { User } from "../types/user.js";
import { HttpError } from "../utils/http-error.js";
import { canTransition, isFinished, ratingStars, RATING_MAX } from "../utils/request-rules.js";
import type { RequestUpdate } from "../utils/request-validation.js";

const viewerOf = (user: User) => ({ admin: user.role === "administrator", userId: user.id });

export const RequestService = {
  /** Bandeja del administrador o pedidos del cliente. */
  async list(user: User) {
    return RequestModel.list(viewerOf(user));
  },

  /** Pedido con su conversación. */
  async detail(user: User, id: string) {
    const viewer = viewerOf(user);
    const request = await RequestModel.findForViewer(id, viewer);
    if (!request) throw new HttpError(404, "Solicitud no encontrada.");
    const events = await RequestEventModel.listForRequest(id, viewer.admin);
    return { request, events };
  },

  /** Mensaje, cambio de estado o calificación del cliente. */
  async update(user: User, id: string, input: RequestUpdate) {
    const viewer = viewerOf(user);
    if (input.internal && !viewer.admin)
      throw new HttpError(403, "Solo el administrador puede crear notas internas.");
    if (!input.message && !input.status && !input.rating)
      throw new HttpError(400, "Escribe un mensaje o selecciona un estado.");
    if (input.rating && (viewer.admin || input.status || input.internal))
      throw new HttpError(403, "Solo el cliente puede calificar su pedido.");
    await transaction(async (db) => {
      const item = await RequestModel.findForUpdate(id, viewer, db);
      if (!item) throw new HttpError(404, "Solicitud no encontrada.");
      if (
        input.status &&
        ((!viewer.admin && item.payment_method !== "cod") || !canTransition(user.role, item.status, input.status))
      )
        throw new HttpError(409, "Ese cambio de estado no está permitido.");
      if (!input.rating && isFinished(item.status))
        throw new HttpError(409, "Este pedido ya está finalizado. Puedes consultar el historial de mensajes.");
      if (input.rating) {
        if (item.status !== "delivered") throw new HttpError(409, "Podrás calificar cuando el pedido llegue.");
        if (item.rating) throw new HttpError(409, "Ya calificaste este pedido. ¡Gracias!");
        await RequestModel.rate(id, input.rating, db);
        await RequestEventModel.create(
          {
            request_id: id,
            author_id: user.id,
            message: `El cliente calificó el pedido: ${ratingStars(input.rating)} (${input.rating} de ${RATING_MAX}).`,
            status: null,
            system: true,
          },
          db,
        );
        return;
      }
      await RequestModel.touch(id, input.status ?? null, db);
      await RequestEventModel.create(
        {
          request_id: id,
          author_id: user.id,
          message: input.message || "Estado actualizado.",
          status: input.status ?? null,
          internal: input.internal,
          system: false,
        },
        db,
      );
    });
  },
};

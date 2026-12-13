/**
 * Estados de un pedido y cambios permitidos. Los usan el panel (qué botones
 * mostrar) y el servidor (que es quien manda y vuelve a comprobarlo).
 * Debe ser igual a frontend/src/services/request-rules.ts.
 */
export const requestStatuses = {
  new: "Por confirmar",
  reviewing: "Por confirmar",
  quoted: "Por confirmar",
  confirmed: "Confirmada",
  preparing: "Confirmada",
  shipped: "Enviada",
  delivered: "Entregada",
  closed: "Entregada",
  cancelled: "Cancelada",
} as const;
export type RequestStatus = keyof typeof requestStatuses;
export type Role = "customer" | "administrator";

/**
 * Flujo vigente: Recibido (new) → Confirmado → Enviado → Entregado, y Cancelado.
 * Entregado y Cancelado cierran el pedido: ya nadie puede escribir ni cambiarlo.
 * reviewing, quoted, preparing y closed ya no se ofrecen; siguen aceptados
 * solo para que los pedidos antiguos puedan continuar su camino.
 */
export const requestTransitions: Record<RequestStatus, RequestStatus[]> = {
  new: ["confirmed", "cancelled"],
  reviewing: ["confirmed", "cancelled"],
  quoted: ["confirmed", "cancelled"],
  confirmed: ["shipped", "cancelled"],
  preparing: ["shipped", "cancelled"],
  shipped: ["delivered"],
  delivered: [],
  closed: [],
  cancelled: [],
};

/** Pedido cerrado: entregado o cancelado. Solo queda calificar (si se entregó). */
export function isFinished(status: RequestStatus) {
  return ["delivered", "closed", "cancelled"].includes(status);
}

/** Largo máximo de un mensaje de la conversación. */
export const MESSAGE_MAX = 3000;
export const RATING_MIN = 1;
export const RATING_MAX = 5;

export function isRequestStatus(value: unknown): value is RequestStatus {
  return typeof value === "string" && Object.hasOwn(requestStatuses, value);
}

/** El administrador sigue el flujo; el cliente solo puede cancelar antes del envío. */
export function canTransition(role: Role, from: RequestStatus, to: RequestStatus) {
  return role === "administrator"
    ? requestTransitions[from].includes(to)
    : to === "cancelled" && ["new", "reviewing", "quoted", "confirmed", "preparing"].includes(from);
}

/** Texto del mensaje automático cuando el cliente califica: ★★★☆☆ (3 de 5). */
export function ratingStars(rating: number) {
  return `${"★".repeat(rating)}${"☆".repeat(RATING_MAX - rating)}`;
}

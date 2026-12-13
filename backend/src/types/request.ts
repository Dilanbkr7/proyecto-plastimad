import type { Delivery } from "../utils/checkout-rules.js";
import type { RequestStatus } from "../utils/request-rules.js";

/** Línea de un pedido de carrito, guardada en requests.items. */
export type OrderLine = {
  product_id: string;
  color: string;
  quantity: number;
  name: string;
  unit_price_cents: number;
  subtotal_cents: number;
  image_url: string;
};

/** Datos para registrar un pedido contraentrega. */
export type NewRequest = {
  id: string;
  user_id: string;
  product_id: string | null;
  title: string;
  description: string;
  quantity: number;
  color: string;
  unit_price_cents: number;
  estimated_total_cents: number;
  product_snapshot: unknown | null;
  delivery: Delivery;
  checkout_key: string;
  items: OrderLine[] | null;
  /** Imagen guardada con el pedido (propuesta con IA). */
  analysis_id?: string | null;
};

export type CheckoutReceipt = {
  id: string;
  total_cents: number;
  payment_method: "cod";
  duplicate: boolean;
};

/** Pedido tal como lo ve el panel (con datos del cliente). */
export type CommercialRequest = {
  id: string;
  user_id: string;
  customer_name: string;
  customer_email: string;
  product_name?: string | null;
  product_id: string | null;
  analysis_id: string | null;
  title: string;
  description: string;
  quantity: number;
  color: string;
  size: string;
  finish: string;
  unit_price_cents: number;
  estimated_total_cents: number;
  status: RequestStatus;
  created_at: Date;
  updated_at: Date;
  product_snapshot: Record<string, unknown> | null;
  delivery: Delivery | null;
  payment_method: "cod" | null;
  items: OrderLine[] | null;
  rating: number | null;
  rated_at: Date | null;
  analysis_context?: string | null;
  analysis_summary?: string | null;
};

/** Mensaje o cambio de estado de la conversación de un pedido. */
export type RequestEvent = {
  id: string;
  request_id: string;
  author_id: string;
  author_name: string;
  message: string;
  status: RequestStatus | null;
  internal: boolean;
  system: boolean;
  created_at: Date;
};

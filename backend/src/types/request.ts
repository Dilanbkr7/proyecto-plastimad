import type { Delivery } from "../utils/checkout-rules.js";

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
};

export type CheckoutReceipt = {
  id: string;
  total_cents: number;
  payment_method: "cod";
  duplicate: boolean;
};

import type { Delivery } from "../services/checkout-rules";
import type { RequestStatus } from "../services/request-rules";
import type { Product } from "./product";

/** Línea de un pedido (una maceta con su color). */
export interface OrderLine {
  product_id: string;
  name: string;
  color: string;
  quantity: number;
  unit_price_cents: number;
  subtotal_cents: number;
  image_url: string;
}

export interface CommercialRequest {
  items?: OrderLine[] | null;
  id: string;
  user_id: string;
  customer_name: string;
  customer_email: string;
  product_name: string | null;
  product_snapshot?: Product | null;
  delivery?: Delivery | null;
  payment_method?: "cod" | null;
  unit_price_cents?: number;
  title: string;
  description: string;
  quantity: number;
  color: string;
  size: string;
  finish: string;
  estimated_total_cents: number;
  status: RequestStatus;
  created_at: string;
  updated_at: string;
  analysis_id: string | null;
  /** Calificación del cliente (1 a 5) al recibir el pedido. */
  rating?: number | null;
  rated_at?: string | null;
  /** Solo en el detalle: origen y resumen de la imagen guardada con el pedido. */
  analysis_context?: string | null;
  analysis_summary?: string | null;
}

export interface RequestEvent {
  id: string;
  author_id: string;
  author_name: string;
  message: string;
  status: RequestStatus | null;
  internal: boolean;
  system?: boolean;
  created_at: string;
}

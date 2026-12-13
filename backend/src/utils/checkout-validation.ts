import {
  CART_LINES_MAX,
  TOTAL_MAX_CENTS,
  deliveryFields,
  deliveryIssues,
  validQuantity,
  type Delivery,
} from "./checkout-rules.js";
import { HttpError } from "./http-error.js";
import { ValidationError } from "./validation.js";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type OrderItem = { product_id: string; color: string; quantity: number };
/** Compra de una maceta desde la ficha («Comprar ahora»). */
export type SingleCheckout = {
  kind: "single";
  checkout_key: string;
  delivery: Delivery;
  /** Propuesta creada con IA: su imagen queda guardada en el pedido. */
  personalization_id?: string;
} & OrderItem;
/** Compra de todo el carrito. */
export type CartCheckout = {
  kind: "cart";
  checkout_key: string;
  delivery: Delivery;
  items: OrderItem[];
  expected_total_cents: number;
};

function item(value: unknown, issues: string[], prefix = ""): OrderItem {
  const v = (value && typeof value === "object" ? value : {}) as Record<string, unknown>;
  if (typeof v.product_id !== "string" || !UUID.test(v.product_id)) issues.push(`${prefix}producto no válido.`);
  const color = typeof v.color === "string" ? v.color.trim() : "";
  if (!color || color.length > 40) issues.push(`${prefix}color no válido.`);
  if (!validQuantity(v.quantity)) issues.push(`${prefix}la cantidad debe ser de 1 a 99.`);
  return { product_id: String(v.product_id), color, quantity: Number(v.quantity) };
}

/** Valida el cuerpo de POST /api/checkout: una maceta o el carrito completo. */
export function parseCheckout(input: unknown): SingleCheckout | CartCheckout {
  if (!input || typeof input !== "object" || Array.isArray(input))
    throw new HttpError(400, "Solicitud inválida.");
  const body = input as Record<string, unknown>;
  const issues: string[] = [];
  if (typeof body.checkout_key !== "string" || !UUID.test(body.checkout_key))
    issues.push("Clave de compra no válida.");
  if (body.payment_method !== "cod") issues.push("La única forma de pago es contraentrega.");
  const rawDelivery = (body.delivery && typeof body.delivery === "object" ? body.delivery : {}) as Record<string, unknown>;
  issues.push(...deliveryIssues(rawDelivery));
  const delivery = Object.fromEntries(
    deliveryFields.map((f) => [f.name, typeof rawDelivery[f.name] === "string" ? (rawDelivery[f.name] as string).trim() : ""]),
  ) as Delivery;
  const checkout_key = String(body.checkout_key);

  if ("items" in body) {
    const list = body.items;
    let items: OrderItem[] = [];
    if (!Array.isArray(list) || list.length < 1 || list.length > CART_LINES_MAX)
      issues.push(`El carrito debe tener de 1 a ${CART_LINES_MAX} productos.`);
    else items = list.map((value, i) => item(value, issues, `Producto ${i + 1}: `));
    const expected = body.expected_total_cents;
    if (!Number.isInteger(expected) || (expected as number) < 1 || (expected as number) > TOTAL_MAX_CENTS)
      issues.push("Total esperado no válido.");
    if (issues.length) throw new ValidationError(issues);
    return { kind: "cart", checkout_key, delivery, items, expected_total_cents: expected as number };
  }
  const single = item(body, issues);
  const proposal = body.personalization_id;
  if (proposal !== undefined && (typeof proposal !== "string" || !UUID.test(proposal)))
    issues.push("Propuesta no válida.");
  if (issues.length) throw new ValidationError(issues);
  return {
    kind: "single",
    checkout_key,
    delivery,
    ...single,
    ...(typeof proposal === "string" ? { personalization_id: proposal } : {}),
  };
}

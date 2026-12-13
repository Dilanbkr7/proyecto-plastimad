import { randomUUID } from "node:crypto";
import { transaction, type Db } from "../config/db.js";
import { AuditModel } from "../models/audit.model.js";
import { ProductModel } from "../models/product.model.js";
import { RequestEventModel } from "../models/request-event.model.js";
import { RequestModel } from "../models/request.model.js";
import { UserModel } from "../models/user.model.js";
import type { Product } from "../types/product.js";
import type { CheckoutReceipt, NewRequest, OrderLine } from "../types/request.js";
import type { User } from "../types/user.js";
import { QUANTITY_MAX, TOTAL_MAX_CENTS } from "../utils/checkout-rules.js";
import type { CartCheckout, OrderItem, SingleCheckout } from "../utils/checkout-validation.js";
import { HttpError } from "../utils/http-error.js";
import { money } from "../utils/money.js";

const shortId = (id: string) => id.slice(0, 8).toUpperCase();
const sellable = (p: Product | undefined, color: string): p is Product =>
  Boolean(p && p.price_cents > 0 && p.colors.includes(color));

const closing =
  "Forma de pago: contraentrega. El pago está pendiente y se realiza al recibir el pedido. La fecha de entrega se coordina contigo antes del despacho.\nEl equipo PLASTIMAD continuará la atención en esta conversación. Puedes escribirnos aquí para coordinar tu entrega.";

/**
 * Bloquea al cliente mientras compra (dos reintentos a la vez no duplican el
 * pedido) y devuelve el pedido anterior si ya usó esta clave de compra.
 */
async function lockAndFindPrevious(user: User, key: string, db: Db): Promise<CheckoutReceipt | null> {
  await UserModel.findByIdForUpdate(user.id, db);
  const previous = await RequestModel.findByCheckoutKey(user.id, key, db);
  return previous
    ? { id: previous.id, total_cents: previous.estimated_total_cents, payment_method: "cod", duplicate: true }
    : null;
}

async function save(user: User, request: NewRequest, message: string, action: string, db: Db) {
  await RequestModel.create(request, db);
  await RequestEventModel.create(
    { request_id: request.id, author_id: user.id, message, status: "new", system: true },
    db,
  );
  await AuditModel.record(action, user.id, request.id, db);
}

export const CheckoutService = {
  /** «Comprar ahora»: una maceta, un color y una cantidad. */
  async single(user: User, input: SingleCheckout): Promise<CheckoutReceipt> {
    return transaction(async (db) => {
      const previous = await lockAndFindPrevious(user, input.checkout_key, db);
      if (previous) return previous;
      const [product] = await ProductModel.findForCheckout([input.product_id], db);
      if (!sellable(product, input.color)) throw new HttpError(400, "Producto, precio o color no disponible.");
      const total = product.price_cents * input.quantity;
      if (total > TOTAL_MAX_CENTS) throw new HttpError(400, "El importe supera el límite permitido.");
      const id = randomUUID();
      const message = `¡Gracias por tu compra, ${input.delivery.full_name}! Tu pedido #${shortId(id)} fue registrado correctamente.\n${product.name} · ${input.color}\nCantidad: ${input.quantity}\nPrecio unitario: ${money(product.price_cents)}\nTotal a pagar: ${money(total)} (IVA y transporte incluidos)\n${closing}`;
      await save(
        user,
        {
          id,
          user_id: user.id,
          product_id: product.id,
          title: `Pedido: ${product.name}`,
          description:
            "Compra contraentrega. Precio con IVA y transporte incluidos. Coordinar la fecha de entrega en esta conversación antes del despacho.",
          quantity: input.quantity,
          color: input.color,
          unit_price_cents: product.price_cents,
          estimated_total_cents: total,
          product_snapshot: product,
          delivery: input.delivery,
          checkout_key: input.checkout_key,
          items: null,
        },
        message,
        "checkout.cod.created",
        db,
      );
      return { id, total_cents: total, payment_method: "cod", duplicate: false };
    });
  },

  /** Todo el carrito en un solo pedido. El total se recalcula con los precios de la base. */
  async cart(user: User, input: CartCheckout): Promise<CheckoutReceipt> {
    return transaction(async (db) => {
      const previous = await lockAndFindPrevious(user, input.checkout_key, db);
      if (previous) return previous;
      const grouped = new Map<string, OrderItem>();
      for (const item of input.items) {
        const key = `${item.product_id}:${item.color}`;
        const quantity = (grouped.get(key)?.quantity || 0) + item.quantity;
        if (quantity > QUANTITY_MAX) throw new HttpError(400, "El máximo es 99 unidades por maceta y color.");
        grouped.set(key, { ...item, quantity });
      }
      const products = await ProductModel.findForCheckout([...new Set(input.items.map((i) => i.product_id))], db);
      const lines: OrderLine[] = [...grouped.values()].map((item) => {
        const product = products.find((p) => p.id === item.product_id);
        if (!sellable(product, item.color))
          throw new HttpError(
            400,
            "Una maceta o color del carrito ya no está disponible. Revisa el carrito antes de continuar.",
          );
        return {
          ...item,
          name: product.name,
          unit_price_cents: product.price_cents,
          subtotal_cents: product.price_cents * item.quantity,
          image_url: product.image_url,
        };
      });
      const total = lines.reduce((sum, line) => sum + line.subtotal_cents, 0);
      if (total > TOTAL_MAX_CENTS) throw new HttpError(400, "El importe supera el límite permitido.");
      if (input.expected_total_cents !== total)
        throw new HttpError(
          409,
          "El precio de un producto cambió. Recarga la página y revisa el nuevo total antes de confirmar.",
        );
      const single = lines.length === 1 ? products.find((p) => p.id === lines[0].product_id)! : null;
      const quantity = lines.reduce((sum, line) => sum + line.quantity, 0);
      const colors = [...new Set(lines.map((line) => line.color))];
      const id = randomUUID();
      const summary = lines
        .map(
          (line) =>
            `${line.name} · ${line.color}\nCantidad: ${line.quantity} · Precio unitario: ${money(line.unit_price_cents)} · Subtotal: ${money(line.subtotal_cents)}`,
        )
        .join("\n\n");
      const message = `¡Gracias por tu compra, ${input.delivery.full_name}! Tu pedido #${shortId(id)} fue registrado correctamente.\n${summary}\n\nTotal a pagar: ${money(total)} (IVA y transporte incluidos)\n${closing}`;
      await save(
        user,
        {
          id,
          user_id: user.id,
          product_id: single?.id ?? null,
          title: single ? `Compra de ${single.name}` : `Pedido de ${quantity} macetas`,
          description: summary,
          quantity,
          color: colors.length === 1 ? colors[0] : "Varios colores",
          unit_price_cents: single ? lines[0].unit_price_cents : 0,
          estimated_total_cents: total,
          product_snapshot: single,
          delivery: input.delivery,
          checkout_key: input.checkout_key,
          items: lines,
        },
        message,
        "checkout.cart.created",
        db,
      );
      return { id, total_cents: total, payment_method: "cod", duplicate: false };
    });
  },
};

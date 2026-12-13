import { ProductModel } from "../models/product.model.js";
import type { Product } from "../types/product.js";
import { answerFromCatalog, detectTopics, normalize } from "../utils/assistant.js";
import { HttpError } from "../utils/http-error.js";
import { money } from "../utils/money.js";
import { personalizationProducts } from "../utils/personalization-rules.js";
import { StorefrontService } from "./storefront.service.js";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const AssistantService = {
  /** Responde con la información publicada del catálogo (sin IA externa). */
  async reply(input: { message: string; product_id?: string }) {
    let product: Product = (await StorefrontService.data()).product;
    if (input.product_id && input.product_id !== product.id) {
      const found = UUID.test(input.product_id) ? await ProductModel.findById(input.product_id) : null;
      if (!found || !found.active) throw new HttpError(404, "Producto no disponible.");
      product = found;
    }
    const collection = (await ProductModel.list(false))
      .filter((p) => personalizationProducts[p.id])
      .sort((a, b) => a.name.localeCompare(b.name, "es"));
    const message = normalize(input.message);
    const named = [...collection]
      .sort((a, b) => b.name.length - a.name.length)
      .find((p) => message.includes(normalize(p.name)));
    if (named) product = named;
    const asksCollection = !named && /catalogo|coleccion|modelos|todas las macetas|opciones|precios/.test(message);
    return {
      content:
        asksCollection && collection.length
          ? "Colección publicada de PLASTIMAD:\n" +
            collection
              .map(
                (p) =>
                  `${p.name}: ${p.price_cents ? money(p.price_cents) : "precio a consultar"} por ${p.unit}. Colores: ${p.colors.join(", ")}.`,
              )
              .join("\n") +
            "\nPuedes consultar cada modelo en La colección y continuar con Comprar ahora."
          : answerFromCatalog(detectTopics(input.message), product),
      mode: "catalog" as const,
      notice: "Respuestas basadas en información publicada de PLASTIMAD.",
      product_id: product.id,
    };
  },
};

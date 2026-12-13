import { ProductModel } from "../models/product.model.js";
import { answerFromCatalog, detectTopics, namedProducts } from "../utils/assistant.js";

export const AssistantService = {
  /**
   * Responde con la información de la base de datos (sin IA externa). Consulta
   * todas las macetas publicadas, así una maceta nueva entra sola en las respuestas.
   */
  async reply(input: { message: string }) {
    const products = (await ProductModel.list(false))
      .filter((p) => p.active)
      .sort((a, b) => a.name.localeCompare(b.name, "es"));
    const named = namedProducts(input.message, products);
    return {
      content: answerFromCatalog(detectTopics(input.message), named, products),
      mode: "catalog" as const,
      notice: "Respuestas basadas en el catálogo de PLASTIMAD.",
    };
  },
};

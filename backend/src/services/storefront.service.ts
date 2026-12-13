import { planterCollection } from "../data/planter-collection.js";
import { ProductModel } from "../models/product.model.js";
import type { Product } from "../types/product.js";

const base = planterCollection[0];

/** Semiesférica de respaldo cuando todavía no hay un producto destacado publicado. */
export const brochurePlanter: Product = {
  id: base.id,
  name: base.name,
  description: base.description,
  category: "Macetas",
  price_cents: base.price_cents,
  length_cm: base.length_cm,
  width_cm: base.width_cm,
  height_cm: base.height_cm,
  unit: "unidad",
  colors: ["Negro carbón", "Tomate", "Celeste"],
  sizes: ["Medidas referenciales del prototipo"],
  model_url: "",
  image_url: "/images/coleccion/semiesferica.webp",
  active: true,
  demo: false,
  featured: false,
};

export const StorefrontService = {
  /** Datos de la portada: el producto destacado o la maceta de respaldo. */
  async data(): Promise<{ product: Product; published: boolean }> {
    const product = await ProductModel.findFeatured();
    return { product: product || brochurePlanter, published: Boolean(product) };
  },
};

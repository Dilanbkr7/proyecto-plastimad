export interface Product {
  id: string;
  name: string;
  description: string;
  category: string;
  price_cents: number;
  unit: string;
  colors: string[];
  sizes: string[];
  model_url: string;
  image_url: string;
  active: boolean;
  demo: boolean;
  length_cm: number | null;
  width_cm: number | null;
  height_cm: number | null;
  featured: boolean;
  created_at?: Date | string;
}

/** Datos que el administrador envía al crear o editar un producto. */
export type ProductInput = Omit<Product, "id" | "unit" | "created_at">;

export type MediaKind = "model" | "image";

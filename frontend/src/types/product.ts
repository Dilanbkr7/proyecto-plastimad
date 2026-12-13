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
  length_cm?: number | null;
  width_cm?: number | null;
  height_cm?: number | null;
  featured?: boolean;
}

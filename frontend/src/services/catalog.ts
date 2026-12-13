import type { Product } from "../types/product";

/** Colores de fabricación. El modelo 3D se sube en Negro carbón y se tiñe con los demás. */
export const planterColors = [
  { id: "negro", name: "Negro carbón", hex: "#30322e" },
  { id: "tomate", name: "Tomate", hex: "#bb5134" },
  { id: "verde", name: "Verde naturaleza", hex: "#447043" },
  { id: "celeste", name: "Celeste", hex: "#8bbbd4" },
];

/** Las 6 macetas base (id fijos) y el nombre de su modelo en public/models/coleccion. */
export const planterCollection = [
  { id: "3cc67eb1-e5b8-4fc8-9d4f-100000000001", slug: "semiesferica" },
  { id: "3cc67eb1-e5b8-4fc8-9d4f-100000000002", slug: "conica" },
  { id: "3cc67eb1-e5b8-4fc8-9d4f-100000000003", slug: "hexagonal" },
  { id: "3cc67eb1-e5b8-4fc8-9d4f-100000000004", slug: "esferica" },
  { id: "3cc67eb1-e5b8-4fc8-9d4f-100000000005", slug: "cilindrica" },
  { id: "3cc67eb1-e5b8-4fc8-9d4f-100000000006", slug: "facetada" },
];
const planterModels = Object.fromEntries(
  planterCollection.map((item) => [item.id, `/models/coleccion/${item.slug}.glb`]),
) as Record<string, string>;

/** Fotos y modelos subidos desde el panel y servidos por /api/products/:id/:kind. */
export const uploadedMedia = (kind: "model" | "image") =>
  new RegExp(
    `^/api/products/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/${kind}\\?v=\\d{1,16}$`,
  );

export function productModelUrl(product: Product) {
  const value = product.model_url || planterModels[product.id] || "";
  return /^\/models\/[a-zA-Z0-9_\-/]+\.glb$/.test(value) || uploadedMedia("model").test(value)
    ? value
    : "";
}

export function money(cents: number) {
  return new Intl.NumberFormat("es-EC", { style: "currency", currency: "USD" }).format(cents / 100);
}

export function dimensions(p: Product) {
  if (p.length_cm && p.width_cm)
    return p.height_cm
      ? `${p.width_cm} × ${p.length_cm} × ${p.height_cm} cm (ancho × profundidad × alto)${p.sizes.some((size) => /referencial/i.test(size)) ? " · referencial" : ""}`
      : `Base de ${p.width_cm} × ${p.length_cm} cm (ancho × profundidad) · altura por confirmar`;
  return "Medidas por confirmar con el equipo comercial";
}

/**
 * Tamaños según el lado más ancho de la base, tomados de las 6 macetas:
 * Pequeña ≤ 50 cm, Mediana 51–70 cm y Grande > 70 cm. Cada uno sugiere
 * medidas iniciales que el administrador puede ajustar.
 */
export const sizePresets = [
  { name: "Pequeña", length_cm: 45, width_cm: 45, height_cm: 55, range: "Hasta 50 cm de ancho", like: "Cilíndrica y Hexagonal" },
  { name: "Mediana", length_cm: 60, width_cm: 60, height_cm: 55, range: "De 51 a 70 cm de ancho", like: "Esférica, Cónica y Facetada" },
  { name: "Grande", length_cm: 80, width_cm: 80, height_cm: 50, range: "Más de 70 cm de ancho", like: "Semiesférica" },
] as const;
export type SizeName = (typeof sizePresets)[number]["name"];

export function classifySize(length_cm?: number | null, width_cm?: number | null): SizeName | "" {
  const side = Math.max(length_cm || 0, width_cm || 0);
  if (!side) return "";
  return side <= 50 ? "Pequeña" : side <= 70 ? "Mediana" : "Grande";
}

/** El tamaño guardado si es uno de los tres; si no, el que indican las medidas. */
export function productSize(p: Product): SizeName | "" {
  const saved = sizePresets.find((s) => p.sizes?.includes(s.name));
  return saved?.name || classifySize(p.length_cm, p.width_cm);
}

/** Semiesférica de respaldo mientras carga la tienda; la base de datos manda al cargar. */
export const brochurePlanter: Product = {
  id: planterCollection[0].id,
  name: "Semiesférica",
  description:
    "Una silueta baja y redondeada, de boca amplia y líneas suaves. Su acabado de textura visible destaca el follaje y aporta equilibrio visual a patios, terrazas y composiciones de jardín. Medidas referenciales del prototipo, por confirmar con el equipo.",
  category: "Macetas",
  price_cents: 2500,
  length_cm: 80,
  width_cm: 80,
  height_cm: 35,
  unit: "unidad",
  colors: ["Negro carbón", "Tomate", "Celeste"],
  sizes: ["Medidas referenciales del prototipo"],
  model_url: "",
  image_url: "/images/coleccion/semiesferica.webp",
  active: true,
  demo: false,
};

/** Fotos subidas desde el panel: vienen de la API y nunca se tiñen. */
export const isUploadedMedia = (src: string) => src.startsWith("/api/") || src.startsWith("blob:");

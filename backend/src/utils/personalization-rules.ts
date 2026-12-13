/**
 * Reglas de la personalización con IA. Las usan el formulario y el servidor.
 * Debe ser igual a frontend/src/services/personalization-rules.ts.
 */
import type { Product } from "../types/product.js";

/** Colores confirmados por PLASTIMAD para las propuestas (deben existir en products.colors). */
export const personalizationColors = [
  { name: "Negro carbón", hex: "#30322e" },
  { name: "Tomate", hex: "#bb5134" },
  { name: "Celeste", hex: "#8bbbd4" },
] as const;
export const EXPECTED_PRODUCTS = 6;
/** Las 6 macetas base y su foto local de referencia. */
export const personalizationProducts: Record<string, string> = {
  "3cc67eb1-e5b8-4fc8-9d4f-100000000001": "semiesferica",
  "3cc67eb1-e5b8-4fc8-9d4f-100000000002": "conica",
  "3cc67eb1-e5b8-4fc8-9d4f-100000000003": "hexagonal",
  "3cc67eb1-e5b8-4fc8-9d4f-100000000004": "esferica",
  "3cc67eb1-e5b8-4fc8-9d4f-100000000005": "cilindrica",
  "3cc67eb1-e5b8-4fc8-9d4f-100000000006": "facetada",
};
export const PHOTO_MAX_BYTES = 4_000_000;
export const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"];

export type CatalogSelection = { product_id: string; color: string };
/** Lo que pide el cliente: color elegido o al azar y, si quiere, una maceta concreta. */
export type ColorPreference =
  | { mode: "auto"; product_id?: string }
  | { mode: "selected"; color: string; product_id?: string };
export type ReferenceVariant = CatalogSelection & { image_url: string; source_color: string };
export type PersonalizationCandidate = { product: Product; references: ReferenceVariant[] };
export type PersonalizationCatalog = {
  candidates: PersonalizationCandidate[];
  colors: { name: string; hex: string | null }[];
  expectedProducts: number;
  complete: boolean;
};
export type PersonalizationProposal = {
  image_url: string;
  product: Product;
  selection: CatalogSelection;
  reason?: string;
};

const colorNames: string[] = personalizationColors.map((c) => c.name);

/** Problema de la foto elegida, en español; vacío si se puede usar. */
export function photoIssue(file: { size: number; type: string }) {
  return file.size === 0 || file.size > PHOTO_MAX_BYTES || !PHOTO_TYPES.includes(file.type)
    ? "Usa una foto JPG, PNG o WebP de hasta 4 MB."
    : "";
}

/** Solo rutas locales o direcciones HTTPS. */
export function isImageLocation(value: string) {
  return /^\/(?!\/)[^\s\\]+$/.test(value) || /^https:\/\/[^\s\\]+$/.test(value);
}

/**
 * Macetas y colores que se pueden proponer. La referencia es siempre la foto
 * local de la maceta en Negro carbón; el editor solo cambia el color del material.
 */
export function buildPersonalizationCatalog(products: Product[]): PersonalizationCatalog {
  const candidates = products
    .filter(
      (p) =>
        p.active &&
        !p.demo &&
        personalizationProducts[p.id] &&
        p.category.trim().toLocaleLowerCase("es") === "macetas",
    )
    .map((product) => {
      const photo = `/images/coleccion/${personalizationProducts[product.id]}.webp`;
      return {
        product,
        references: product.colors
          .filter((color) => colorNames.includes(color))
          .map((color) => ({ product_id: product.id, color, image_url: photo, source_color: "Negro carbón" })),
      };
    })
    .filter((c) => c.references.length > 0);
  const colors = colorNames
    .filter((name) => candidates.some((c) => c.references.some((r) => r.color === name)))
    .map((name) => ({ name, hex: personalizationColors.find((c) => c.name === name)?.hex ?? null }));
  return {
    candidates,
    colors,
    expectedProducts: EXPECTED_PRODUCTS,
    complete: candidates.length > 0 && colors.length > 0,
  };
}

/** Los datos comerciales salen del catálogo vigente, nunca de la IA. */
export function resolveProposal(
  catalog: PersonalizationCatalog,
  selection: CatalogSelection,
  preference: ColorPreference,
  image_url: string,
): PersonalizationProposal | null {
  if (!catalog.complete || !isImageLocation(image_url)) return null;
  if (preference.mode === "selected" && selection.color !== preference.color) return null;
  if (preference.product_id && selection.product_id !== preference.product_id) return null;
  const candidate = catalog.candidates.find((c) => c.product.id === selection.product_id);
  if (!candidate?.references.some((r) => r.color === selection.color)) return null;
  return { image_url, product: candidate.product, selection: { ...selection } };
}

/**
 * Candidatas de esta ronda: la maceta elegida o, al azar, las que aún no se han
 * probado; siempre con el color pedido.
 */
export function eligibleCandidates(
  candidates: PersonalizationCandidate[],
  preference: ColorPreference,
  excluded: string[],
) {
  return candidates
    .filter((c) =>
      preference.product_id ? c.product.id === preference.product_id : !excluded.includes(c.product.id),
    )
    .map((c) => ({
      ...c,
      references: c.references.filter((r) => preference.mode === "auto" || r.color === preference.color),
    }))
    .filter((c) => c.references.length > 0);
}

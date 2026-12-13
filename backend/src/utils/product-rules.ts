/**
 * Reglas de texto del catálogo. Las usan tanto el formulario (para avisar al
 * instante) como el servidor (que es quien manda y vuelve a validar).
 * Debe ser igual a frontend/src/services/product-rules.ts.
 */
export const NAME_MAX = 60;
export const NAME_MIN = 3;
export const DESCRIPTION_MIN = 20;
export const DESCRIPTION_MAX = 800;
export const CATEGORY_MAX = 40;
/** Precio máximo por unidad: 300 dólares, en centavos. */
export const PRICE_MAX_CENTS = 30000;
/** Quejas y sugerencias: textos cortos. */
export const FEEDBACK_SUBJECT_MAX = 20;
export const FEEDBACK_MESSAGE_MAX = 30;

/** Colores de PLASTIMAD para todo el sistema: catálogo, vista 3D, carrito y personalización. */
export const PLANTER_COLORS = [
  { id: "negro", name: "Negro carbón", hex: "#30322e" },
  { id: "tomate", name: "Tomate", hex: "#bb5134" },
  { id: "celeste", name: "Celeste", hex: "#8bbbd4" },
] as const;
export const PLANTER_COLOR_NAMES: string[] = PLANTER_COLORS.map((c) => c.name);

/** Forma comparable de un nombre: sin tildes, sin mayúsculas y sin espacios repetidos. */
export function normalizeName(value: string) {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/** Quita espacios sobrantes sin cambiar mayúsculas ni tildes. */
export const tidy = (value: string) => value.replace(/\s+/g, " ").trim();

const allowedName = /^[\p{L}\p{N}][\p{L}\p{N} .,'’&()\-/+]*$/u;
// Cinco veces la misma letra o número seguidos ("Pruebaaaaa", "holaaaaa").
const stretched = /([\p{L}\p{N}])\1{3,}/u;

export function nameProblem(raw: string): string | null {
  const name = tidy(raw);
  if (name.length < NAME_MIN)
    return `El nombre debe tener al menos ${NAME_MIN} letras.`;
  if (name.length > NAME_MAX)
    return `El nombre es muy largo: máximo ${NAME_MAX} caracteres (ahora tiene ${name.length}).`;
  if (!allowedName.test(name))
    return "El nombre solo puede llevar letras, números, espacios y - . , ' & ( ) /";
  if ((name.match(/\p{L}/gu) ?? []).length < 3)
    return "El nombre debe incluir al menos 3 letras.";
  if (stretched.test(name))
    return "El nombre repite una misma letra demasiadas veces. Escribe un nombre real, por ejemplo «Cuadrada alta».";
  if (name.split(" ").some((word) => word.length > 25))
    return "Alguna palabra del nombre es demasiado larga. Sepárala con espacios.";
  return null;
}

export function descriptionProblem(raw: string): string | null {
  const text = tidy(raw);
  if (text.length < DESCRIPTION_MIN)
    return `Cuenta un poco más de la maceta: mínimo ${DESCRIPTION_MIN} caracteres.`;
  if (text.length > DESCRIPTION_MAX)
    return `La descripción es muy larga: máximo ${DESCRIPTION_MAX} caracteres (ahora tiene ${text.length}).`;
  if ((text.match(/\p{L}/gu) ?? []).length < 10)
    return "La descripción debe estar escrita con palabras.";
  if (/([\p{L}\p{N}])\1{5,}/u.test(text))
    return "La descripción repite una misma letra demasiadas veces.";
  if (text.split(" ").some((word) => word.length > 40))
    return "Alguna palabra de la descripción es demasiado larga. Sepárala con espacios.";
  return null;
}

export function categoryProblem(raw: string): string | null {
  const category = tidy(raw);
  if (category.length < 2) return "La categoría debe tener al menos 2 letras.";
  if (category.length > CATEGORY_MAX)
    return `La categoría es muy larga: máximo ${CATEGORY_MAX} caracteres.`;
  if (!allowedName.test(category) || stretched.test(category))
    return "La categoría solo puede llevar letras, números y espacios.";
  return null;
}

/** ¿Ya existe otro producto con este nombre? (ignora tildes, mayúsculas y espacios) */
export function duplicateOf<T extends { id: string; name: string }>(
  name: string,
  products: T[],
  currentId = "",
) {
  const wanted = normalizeName(name);
  return products.find(
    (p) => p.id !== currentId && normalizeName(p.name) === wanted,
  );
}

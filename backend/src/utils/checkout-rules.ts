/**
 * Reglas de la compra contraentrega. Las usan el formulario (aviso inmediato)
 * y el servidor (que es quien manda y vuelve a validar).
 * Debe ser igual a frontend/src/services/checkout-rules.ts.
 */
export const QUANTITY_MIN = 1;
export const QUANTITY_MAX = 99;
/** Líneas distintas (maceta + color) que admite un carrito. */
export const CART_LINES_MAX = 30;
/** Límite de un INT en la base de datos. */
export const TOTAL_MAX_CENTS = 2147483647;

export const deliveryFields = [
  { name: "full_name", label: "Nombre de quien recibe", min: 3, max: 100 },
  { name: "phone", label: "Teléfono de contacto", min: 7, max: 30 },
  { name: "city", label: "Ciudad o sector", min: 2, max: 100 },
  { name: "address", label: "Dirección de entrega", min: 10, max: 350 },
  { name: "reference", label: "Referencia del lugar", min: 5, max: 350 },
] as const;

export type DeliveryField = (typeof deliveryFields)[number]["name"];
export type Delivery = Record<DeliveryField, string>;

/** Problemas de los datos de entrega, en español. Vacío si todo está bien. */
export function deliveryIssues(input: Partial<Record<DeliveryField, unknown>>): string[] {
  const issues: string[] = [];
  for (const field of deliveryFields) {
    const raw = input[field.name];
    const value = typeof raw === "string" ? raw.trim() : "";
    if (!value) issues.push(`${field.label}: es obligatorio.`);
    else if (value.length < field.min)
      issues.push(`${field.label}: escribe al menos ${field.min} caracteres.`);
    else if (value.length > field.max)
      issues.push(`${field.label}: escribe como máximo ${field.max} caracteres.`);
    else if (field.name === "phone") {
      if (!/^[+\d()\s-]+$/.test(value)) issues.push("Escribe un teléfono válido.");
      else if (value.replace(/\D/g, "").length < 7)
        issues.push("El teléfono debe tener al menos 7 dígitos.");
    }
  }
  return issues;
}

/** Cantidad válida por línea: entero de 1 a 99. */
export const validQuantity = (value: unknown) =>
  Number.isInteger(value) && (value as number) >= QUANTITY_MIN && (value as number) <= QUANTITY_MAX;

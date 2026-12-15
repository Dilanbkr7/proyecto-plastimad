import type { Product } from "../types/product.js";
import { money } from "./money.js";

/** Temas que reconoce el asistente de la tienda. */
export type Topic =
  | "catalog"
  | "price"
  | "colors"
  | "dimensions"
  | "features"
  | "contact"
  | "availability"
  | "analysis"
  | "feedback"
  | "unknown";

/**
 * Palabras (sin tildes y en minúsculas) con las que el asistente reconoce cada
 * tema. Basta con que la pregunta contenga una de ellas: «cuestan» contiene
 * «cuest», «medidas» contiene «medida», etc. Para que entienda una palabra
 * nueva, agrégala a la lista del tema.
 */
export const topicKeywords: Record<Exclude<Topic, "unknown">, string[]> = {
  catalog: [
    "catalogo", "coleccion", "modelos", "modelo tienen", "todas", "todos", "cuales", "que macetas",
    "tipos", "opciones", "lista", "variedad", "que tienen", "que venden", "productos",
  ],
  price: [
    "precio", "cuest", "costo", "coste", "vale", "valor", "dolar", "plata", "cuanto sale", "cuanto es",
    "tarifa", "barat", "caro", "economic", "$",
  ],
  colors: ["color", "tono", "negro", "carbon", "tomate", "rojo", "naranja", "celeste", "azul", "pintad"],
  dimensions: [
    "medida", "mide", "miden", "tamano", "dimension", "alto", "altura", "ancho", "largo", "profund",
    "diametro", "grande", "pequen", "capacidad", "cm", "centimetro", "metro", "espacio ocupa",
  ],
  features: [
    "caracter", "material", "recicla", "madera", "plastic", "diseno", "hech", "describ", "descripcion",
    "como es", "como son", "resist", "dura", "lluvia", " sol ", "soleado", "exterior", "interior", "terraza", "patio",
    "jardin", "mantenimiento", "silueta",
  ],
  contact: ["compr", "cotiza", "asesor", "contact", "solicitud", "humano", "pedido", "carrito", "whatsapp"],
  availability: ["envio", "entrega", "stock", "disponib", "garantia", "pago", "descuento", "contraentrega", "domicilio"],
  analysis: ["personaliz", "foto", "imagen", "mi espacio", "propuesta", "inteligencia artificial", " ia "],
  feedback: ["queja", "sugerencia", "reclamo", "opinion"],
};

export const normalize = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();

export function priceLabel(p: Product) {
  return p.price_cents
    ? `${money(p.price_cents)} por ${p.unit}`
    : "Precio a consultar";
}

export function dimensions(p: Product) {
  if (p.length_cm && p.width_cm)
    return p.height_cm
      ? `${p.width_cm} × ${p.length_cm} × ${p.height_cm} cm (ancho × profundidad × alto)`
      : `Base de ${p.width_cm} × ${p.length_cm} cm (ancho × profundidad) · altura por confirmar`;
  return p.sizes.length ? p.sizes.join(", ") : "Medidas por confirmar con el equipo comercial";
}

/** Reconoce los temas de la pregunta por palabras clave. */
export function detectTopics(message: string): Topic[] {
  const text = ` ${normalize(message)} `;
  const topics = (Object.keys(topicKeywords) as Exclude<Topic, "unknown">[]).filter((topic) =>
    topicKeywords[topic].some((word) => text.includes(word)),
  );
  return topics.length ? topics : ["unknown"];
}

/** Macetas nombradas en la pregunta («la cónica», «hexagonales»…), tal como están en la base de datos. */
export function namedProducts(message: string, products: Product[]) {
  const text = normalize(message);
  return products.filter((p) => text.includes(normalize(p.name)));
}

/** Respuesta cuando la pregunta no tiene relación con el catálogo de PLASTIMAD. */
export const OUT_OF_SCOPE =
  "No encontré esa información en el catálogo de PLASTIMAD. Para consultas que no aparecen aquí, puedes contactar a un asesor de PLASTIMAD con «Prefiero atención comercial» o escribirnos en «Te escuchamos».";

const list = (items: string[]) =>
  items.length > 1 ? `${items.slice(0, -1).join(", ")} y ${items[items.length - 1]}` : (items[0] ?? "");

function colorsAnswer(products: Product[]) {
  const sets = new Set(products.map((p) => p.colors.join("|")));
  if (products.length > 1 && sets.size === 1)
    return `Todas las macetas están disponibles en ${list(products[0].colors)}.`;
  return products.map((p) => `${p.name}: ${list(p.colors) || "colores por confirmar"}.`).join("\n");
}

function sheet(p: Product) {
  return `${p.name}: ${p.description}\nPrecio: ${priceLabel(p)}. Medidas: ${dimensions(p)}. Colores: ${list(p.colors)}.`;
}

/**
 * Respuestas con los datos de la base de datos: nunca inventa precios ni
 * condiciones. Responde siempre sobre todas las macetas publicadas (también
 * las que se agreguen después); si la pregunta nombra una, esa va primero.
 */
export function answerFromCatalog(topics: Topic[], named: Product[], all: Product[]) {
  if (!all.length) return "Todavía no hay macetas publicadas. Vuelve pronto o escríbenos desde Solicitar asesoría.";
  // Siempre responde con todas las macetas publicadas; las que nombra la pregunta van primero.
  const products = [...named, ...all.filter((p) => !named.includes(p))];
  const lines = (fn: (p: Product) => string) => products.map(fn).join("\n");
  const answers: Record<Topic, () => string> = {
    catalog: () =>
      `Estas son las ${all.length} macetas de PLASTIMAD:\n` +
      all.map((p) => `${p.name}: ${priceLabel(p)}. Medidas: ${dimensions(p)}.`).join("\n") +
      `\n${colorsAnswer(all)}`,
    price: () =>
      `${lines((p) => `${p.name}: ${priceLabel(p)}.`)}\nEl valor final y el transporte se confirman en tu pedido.`,
    colors: () => colorsAnswer(products),
    dimensions: () => lines((p) => `${p.name}: ${dimensions(p)}.`),
    features: () => lines((p) => `${p.name}: ${p.description}`),
    contact: () =>
      "Puedes comprar con «Comprar ahora» o el carrito y pagar contra entrega. Inicia sesión para enviar tu pedido y ver su seguimiento en Mi cuenta.",
    availability: () =>
      "Las condiciones de entrega, existencias y pago se confirman en tu pedido. El equipo comercial te escribirá por la conversación del pedido.",
    analysis: () =>
      "En «Personaliza tu espacio» subes una foto, eliges la maceta y el color (o dejas que te sorprendamos) y ves la propuesta antes de comprarla.",
    feedback: () =>
      "En la sección «Te escuchamos» puedes registrar una queja o sugerencia. Accede a tu cuenta para enviarla y consultar la respuesta del equipo.",
    unknown: () =>
      named.length
        ? products.map(sheet).join("\n\n")
        : `${OUT_OF_SCOPE}\n\nYo puedo ayudarte con precios, medidas, colores y características de nuestras macetas: ${list(all.map((p) => p.name))}. Pregúntame, por ejemplo, «¿cuánto cuesta la ${all[0].name}?».`,
  };
  // Si pide el catálogo junto con otro tema (por ejemplo «precios de todas»), basta con el otro tema.
  const chosen = topics.length > 1 ? topics.filter((t) => t !== "catalog") : topics;
  return [...new Set(chosen)].map((topic) => answers[topic]()).join("\n\n");
}

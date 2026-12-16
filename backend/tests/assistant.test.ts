import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Product } from "../src/types/product.js";

vi.mock("../src/services/auth.service.js", () => ({ AuthService: { currentUser: vi.fn() } }));
vi.mock("../src/services/rate-limit.service.js", () => ({ limit: vi.fn() }));
vi.mock("../src/config/db.js", () => ({ getPool: vi.fn(), transaction: vi.fn() }));
vi.mock("../src/models/product.model.js", () => ({
  ProductModel: { list: vi.fn(), findById: vi.fn(), findFeatured: vi.fn() },
}));

const { ProductModel } = await import("../src/models/product.model.js");
const { detectTopics } = await import("../src/utils/assistant.js");
const { createApp } = await import("../src/app.js");

const planter = (id: string, name: string, price_cents: number) =>
  ({
    id,
    name,
    price_cents,
    unit: "unidad",
    demo: false,
    active: true,
    colors: ["Negro carbón", "Tomate", "Celeste"],
    sizes: ["60 × 60 × 70 cm"],
    description: "Maceta de madera plástica reciclada.",
    length_cm: 60,
    width_cm: 60,
    height_cm: 70,
  }) as Product;
const conica = planter("3cc67eb1-e5b8-4fc8-9d4f-100000000002", "Cónica", 3500);
const hexagonal = planter("3cc67eb1-e5b8-4fc8-9d4f-100000000003", "Hexagonal", 2200);

let server: Server;
let base = "";
beforeAll(async () => {
  server = createApp().listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/assistant`;
});
afterAll(() => server.close());
beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(ProductModel.list).mockResolvedValue([conica, hexagonal]);
});
const ask = (message: string) =>
  fetch(base, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: "http://localhost:5173" },
    body: JSON.stringify({ message }),
  });

describe("asistente de la tienda", () => {
  it("reconoce temas por palabras relacionadas", () => {
    expect(detectTopics("¿Cuánto cuesta y qué colores hay?")).toEqual(["price", "colors"]);
    expect(detectTopics("dime el valor")).toEqual(["price"]);
    expect(detectTopics("¿Cuánto cuestan?")).toEqual(["price"]);
    expect(detectTopics("¿Qué tamaño tienen?")).toEqual(["dimensions"]);
    expect(detectTopics("¿Qué altura tiene?")).toEqual(["dimensions"]);
    expect(detectTopics("¿De qué material son?")).toEqual(["features"]);
    expect(detectTopics("Quiero ver la información de una solicitud")).toEqual(["contact"]);
    expect(detectTopics("hola")).toEqual(["unknown"]);
  });

  it("sin nombrar maceta, responde con todas las macetas de la base de datos", async () => {
    const data = await (await ask("¿Cuál es el precio y cuánto miden?")).json();
    expect(data.mode).toBe("catalog");
    expect(data.content).toContain("Cónica: $35,00 por unidad.");
    expect(data.content).toContain("Hexagonal: $22,00 por unidad.");
    expect(data.content).toContain("Hexagonal: 60 × 60 × 70 cm");
  });

  it("precio y entrega: IVA y transporte incluidos, pago contraentrega", async () => {
    const price = await (await ask("¿Cuánto cuesta?")).json();
    expect(price.content).toContain("IVA y transporte incluidos");
    const delivery = await (await ask("¿Cómo es el envío y el pago?")).json();
    expect(delivery.content).toContain("contraentrega");
    expect(delivery.content).toContain("sin costos adicionales");
  });

  it("si nombra una maceta, igual responde con todas y esa va primero", async () => {
    const price = await (await ask("precio de la hexagonal")).json();
    expect(price.content).toContain("Hexagonal: $22,00");
    expect(price.content).toContain("Cónica: $35,00");
    expect(price.content.indexOf("Hexagonal")).toBeLessThan(price.content.indexOf("Cónica"));
  });

  it("una maceta nueva en la base de datos entra sola en las respuestas", async () => {
    const nueva = planter("3cc67eb1-e5b8-4fc8-9d4f-100000000099", "Rectangular", 4000);
    vi.mocked(ProductModel.list).mockResolvedValue([conica, hexagonal, nueva]);
    const all = await (await ask("¿Qué macetas tienen?")).json();
    expect(all.content).toContain("Estas son las 3 macetas de PLASTIMAD");
    expect(all.content).toContain("Rectangular: $40,00");
    const one = await (await ask("Háblame de la rectangular")).json();
    expect(one.content).toContain("Rectangular: Maceta de madera plástica reciclada.");
    expect(one.content).toContain("Precio: $40,00");
    expect(one.content).toContain("Cónica: Maceta de madera plástica reciclada.");
    expect(one.content.startsWith("Rectangular")).toBe(true);
  });

  it("si todas comparten colores lo dice una sola vez", async () => {
    const data = await (await ask("¿Qué colores hay?")).json();
    expect(data.content).toBe("Todas las macetas están disponibles en Negro carbón, Tomate y Celeste.");
  });

  it("si no entiende la pregunta, invita a preguntar por las macetas", async () => {
    const data = await (await ask("¿Cómo se ven las notas en el SAEW de la EPN?")).json();
    expect(data.content).toContain("No encontré esa información en el catálogo de PLASTIMAD");
    expect(data.content).toBe(
      "No encontré esa información en el catálogo de PLASTIMAD.\nPregúntame por nuestros modelos de macetas y te ayudaré con sus precios, medidas, colores y características.",
    );
  });

  it("valida la pregunta", async () => {
    expect((await ask("")).status).toBe(400);
    expect((await ask("x".repeat(1001))).status).toBe(400);
  });
});

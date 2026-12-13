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
    sizes: ["60 × 60 × 70 cm · referencial del prototipo"],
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
  vi.mocked(ProductModel.findFeatured).mockResolvedValue(conica);
  vi.mocked(ProductModel.list).mockResolvedValue([conica, hexagonal]);
});
const ask = (message: string) =>
  fetch(base, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: "http://localhost:5173" },
    body: JSON.stringify({ message, product_id: conica.id }),
  });

describe("asistente de la tienda", () => {
  it("reconoce temas por palabras clave", () => {
    expect(detectTopics("¿Cuánto cuesta y qué colores hay?")).toEqual(["price", "colors"]);
    expect(detectTopics("hola")).toEqual(["unknown"]);
  });

  it("responde precio y medidas con los datos publicados", async () => {
    const data = await (await ask("¿Cuál es el precio y cuánto mide?")).json();
    expect(data.mode).toBe("catalog");
    expect(data.content).toContain("Cónica: $35,00 por unidad · referencial");
    expect(data.content).toContain("60 × 60 × 70 cm");
  });

  it("si nombra otra maceta, responde sobre esa", async () => {
    const data = await (await ask("¿Qué colores tiene la hexagonal?")).json();
    expect(data.product_id).toBe(hexagonal.id);
    expect(data.content).toContain("Colores publicados para Hexagonal");
  });

  it("lista la colección cuando se pide el catálogo", async () => {
    const data = await (await ask("Muéstrame el catálogo")).json();
    expect(data.content).toContain("Colección publicada de PLASTIMAD:");
    expect(data.content).toContain("Hexagonal: $22,00");
  });

  it("valida la pregunta", async () => {
    expect((await ask("")).status).toBe(400);
    expect((await ask("x".repeat(1001))).status).toBe(400);
  });
});

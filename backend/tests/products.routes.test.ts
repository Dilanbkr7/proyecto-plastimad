import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { User } from "../src/types/user.js";

vi.mock("../src/services/auth.service.js", () => ({ AuthService: { currentUser: vi.fn() } }));
vi.mock("../src/services/product.service.js", () => ({
  MEDIA_MAX_BYTES: 5_000_000,
  ProductService: {
    list: vi.fn(),
    save: vi.fn(),
    remove: vi.fn(),
    getMedia: vi.fn(),
    saveMedia: vi.fn(),
    deleteMedia: vi.fn(),
  },
}));

const { AuthService } = await import("../src/services/auth.service.js");
const { ProductService } = await import("../src/services/product.service.js");
const { createApp } = await import("../src/app.js");

const admin = {
  id: "a0000000-0000-4000-8000-000000000000",
  name: "Admin",
  email: "dilan@plastimad.com",
  role: "administrator",
  active: true,
} as User;
const customer = { ...admin, role: "customer" } as User;
const ORIGIN = "http://localhost:5173";
const PRODUCT_ID = "3cc67eb1-e5b8-4fc8-9d4f-100000000009";
const body = {
  name: "Cuadrada alta",
  description: "Una maceta sobria de líneas limpias.",
  category: "Macetas",
  price_cents: 2600,
  colors: ["Negro carbón"],
  sizes: ["Mediana"],
  model_url: "",
  image_url: "",
  active: true,
  demo: false,
};

let server: Server;
let base = "";
beforeAll(async () => {
  server = createApp().listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
});
afterAll(() => server.close());
beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(AuthService.currentUser).mockResolvedValue(admin);
});

const send = (method: string, path: string, data?: unknown, type = "application/json") =>
  fetch(`${base}${path}`, {
    method,
    headers: { "Content-Type": type, Origin: ORIGIN },
    body: data === undefined ? undefined : type === "application/json" ? JSON.stringify(data) : (data as BodyInit),
  });

describe("API de productos", () => {
  it("la tienda ve el catálogo sin iniciar sesión", async () => {
    vi.mocked(AuthService.currentUser).mockResolvedValue(null);
    vi.mocked(ProductService.list).mockResolvedValue([]);
    expect((await fetch(`${base}/products`)).status).toBe(200);
    expect(ProductService.list).toHaveBeenCalledWith(false);
    expect((await fetch(`${base}/products?all=true`)).status).toBe(401);
  });

  it("solo el administrador crea productos", async () => {
    vi.mocked(AuthService.currentUser).mockResolvedValue(customer);
    expect((await send("POST", "/products", body)).status).toBe(403);
    vi.mocked(AuthService.currentUser).mockResolvedValue(admin);
    vi.mocked(ProductService.save).mockResolvedValue({ id: PRODUCT_ID } as never);
    const response = await send("POST", "/products", { ...body, name: "  Cuadrada   alta " });
    expect(response.status).toBe(200);
    expect(vi.mocked(ProductService.save).mock.calls[0][1].name).toBe("Cuadrada alta");
  });

  it("la única categoría es Macetas, aunque llegue otra", async () => {
    vi.mocked(ProductService.save).mockResolvedValue({ id: PRODUCT_ID } as never);
    const response = await send("POST", "/products", { ...body, category: "Herramientas" });
    expect(response.status).toBe(200);
    expect(vi.mocked(ProductService.save).mock.calls[0][1].category).toBe("Macetas");
  });

  it("responde con el problema exacto del nombre", async () => {
    const response = await send("POST", "/products", { ...body, name: "ab" });
    expect(response.status).toBe(400);
    expect((await response.json()).error).toBe("El nombre debe tener al menos 10 caracteres.");
  });

  it("al crear: nombre de 10 a 30, descripción de 10 a 80 y medidas hasta 500 cm", async () => {
    const long = await send("POST", "/products", { ...body, name: "Maceta cuadrada alta de terraza grande" });
    expect((await long.json()).error).toMatch(/máximo 30 caracteres/);
    const text = await send("POST", "/products", { ...body, description: "Una maceta sobria de líneas limpias y modernas, ideal para terrazas, patios y balcones." });
    expect((await text.json()).error).toMatch(/máximo 80 caracteres/);
    const tall = await send("POST", "/products", { ...body, height_cm: 501 });
    expect(tall.status).toBe(400);
  });

  it("borra sin exigir JSON y sube archivos como bytes", async () => {
    expect((await send("DELETE", `/products/${PRODUCT_ID}`, undefined, "")).status).toBe(200);
    expect(ProductService.remove).toHaveBeenCalledWith(admin, PRODUCT_ID);
    vi.mocked(ProductService.saveMedia).mockResolvedValue({ url: "/x", bytes: 3 });
    const upload = await send("PUT", `/products/${PRODUCT_ID}/image`, new Uint8Array([1, 2, 3]), "image/jpeg");
    expect(upload.status).toBe(200);
    const data = vi.mocked(ProductService.saveMedia).mock.calls[0][3];
    expect([...data]).toEqual([1, 2, 3]);
  });

  it("entrega la foto con su tipo de archivo", async () => {
    vi.mocked(ProductService.getMedia).mockResolvedValue({
      data: Buffer.from([1, 2]),
      content_type: "image/webp",
      active: true,
      demo: false,
    });
    const response = await fetch(`${base}/products/${PRODUCT_ID}/image?v=1`);
    expect(response.headers.get("content-type")).toBe("image/webp");
    expect((await response.arrayBuffer()).byteLength).toBe(2);
  });
});

import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Product } from "../src/types/product.js";
import type { User } from "../src/types/user.js";

vi.mock("../src/services/auth.service.js", () => ({ AuthService: { currentUser: vi.fn() } }));
vi.mock("../src/services/rate-limit.service.js", () => ({ limit: vi.fn() }));
vi.mock("../src/config/db.js", () => ({
  getPool: vi.fn(),
  transaction: (work: (db: unknown) => unknown) => work({}),
}));
vi.mock("../src/models/user.model.js", () => ({ UserModel: { findByIdForUpdate: vi.fn() } }));
vi.mock("../src/models/audit.model.js", () => ({ AuditModel: { record: vi.fn() } }));
vi.mock("../src/models/request-event.model.js", () => ({ RequestEventModel: { create: vi.fn() } }));
vi.mock("../src/models/request.model.js", () => ({
  RequestModel: { findByCheckoutKey: vi.fn(), create: vi.fn() },
}));
vi.mock("../src/models/product.model.js", () => ({ ProductModel: { findForCheckout: vi.fn() } }));
vi.mock("../src/models/analysis.model.js", () => ({ AnalysisModel: { create: vi.fn() } }));
vi.mock("../src/services/personalization.service.js", () => ({
  PersonalizationService: { readyForOrder: vi.fn() },
}));

const { AuthService } = await import("../src/services/auth.service.js");
const { RequestModel } = await import("../src/models/request.model.js");
const { RequestEventModel } = await import("../src/models/request-event.model.js");
const { ProductModel } = await import("../src/models/product.model.js");
const { AnalysisModel } = await import("../src/models/analysis.model.js");
const { PersonalizationService } = await import("../src/services/personalization.service.js");
const { deliveryIssues, PHONE_MESSAGE } = await import("../src/utils/checkout-rules.js");
const { parseCheckout } = await import("../src/utils/checkout-validation.js");
const { createApp } = await import("../src/app.js");

const customer = {
  id: "c8ecfd22-c558-4dcc-955d-19a9cbcbaa5d",
  name: "Ana",
  email: "ana@correo.com",
  role: "customer",
  active: true,
} as User;
const admin = { ...customer, role: "administrator" } as User;
const KEY = "0f6f1c2e-6a3b-4c5d-8e9f-0a1b2c3d4e5f";
const CONICA = "3cc67eb1-e5b8-4fc8-9d4f-100000000002";
const HEXA = "3cc67eb1-e5b8-4fc8-9d4f-100000000003";
const product = (id: string, name: string, price_cents: number) =>
  ({ id, name, price_cents, colors: ["Negro carbón", "Tomate", "Celeste"], image_url: "/x.webp" }) as Product;
const delivery = {
  full_name: "Ana Pérez",
  phone: "0991234567",
  city: "Quito",
  address: "Av. Amazonas N24 y Colón, edificio Azul",
  reference: "Frente al parque",
};
const single = { product_id: CONICA, color: "Tomate", quantity: 2, checkout_key: KEY, payment_method: "cod", delivery };
const cart = {
  items: [
    { product_id: CONICA, color: "Tomate", quantity: 2 },
    { product_id: HEXA, color: "Negro carbón", quantity: 1 },
  ],
  expected_total_cents: 2 * 3500 + 2200,
  checkout_key: KEY,
  payment_method: "cod",
  delivery,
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
  vi.mocked(AuthService.currentUser).mockResolvedValue(customer);
  vi.mocked(RequestModel.findByCheckoutKey).mockResolvedValue(null);
  vi.mocked(ProductModel.findForCheckout).mockResolvedValue([product(CONICA, "Cónica", 3500), product(HEXA, "Hexagonal", 2200)]);
});

const post = (data: unknown) =>
  fetch(`${base}/checkout`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: "http://localhost:5173" },
    body: JSON.stringify(data),
  });

describe("reglas de entrega", () => {
  it("acepta datos completos", () => expect(deliveryIssues(delivery)).toEqual([]));
  it("rechaza teléfono con letras o pocos dígitos y dirección corta", () => {
    expect(deliveryIssues({ ...delivery, phone: "abc1234567" })).toContain(PHONE_MESSAGE);
    expect(deliveryIssues({ ...delivery, phone: "099123456" })).toContain(PHONE_MESSAGE);
    expect(deliveryIssues({ ...delivery, phone: "09912345678" })).toContain(PHONE_MESSAGE);
    expect(deliveryIssues({ ...delivery, phone: "099 123 4567" })).toContain(PHONE_MESSAGE);
    expect(deliveryIssues({ ...delivery, address: "Calle 1" })[0]).toMatch(/Dirección de entrega: escribe al menos 10/);
  });
  it("valida cantidad de 1 a 99 y hasta 30 líneas", () => {
    expect(() => parseCheckout({ ...single, quantity: 100 })).toThrow(/1 a 99/);
    expect(() => parseCheckout({ ...cart, items: Array(31).fill(cart.items[0]) })).toThrow(/1 a 30/);
    expect(parseCheckout(cart).kind).toBe("cart");
  });
});

describe("API de compra contraentrega", () => {
  it("pide sesión y una cuenta de cliente", async () => {
    vi.mocked(AuthService.currentUser).mockResolvedValue(null);
    expect((await post(single)).status).toBe(401);
    vi.mocked(AuthService.currentUser).mockResolvedValue(admin);
    const response = await post(single);
    expect(response.status).toBe(403);
    expect((await response.json()).error).toMatch(/cuenta de administrador/);
  });

  it("registra «Comprar ahora» con el precio de la base y un mensaje automático", async () => {
    const response = await post(single);
    expect(response.status).toBe(200);
    const data = await response.json();
    expect(data).toMatchObject({ total_cents: 7000, payment_method: "cod", duplicate: false });
    const saved = vi.mocked(RequestModel.create).mock.calls[0][0];
    expect(saved).toMatchObject({ title: "Pedido: Cónica", unit_price_cents: 3500, quantity: 2, color: "Tomate" });
    const event = vi.mocked(RequestEventModel.create).mock.calls[0][0];
    expect(event.message).toContain("Total a pagar: $70,00");
    expect(event).toMatchObject({ status: "new", system: true });
  });

  it("un reintento con la misma clave devuelve el mismo pedido", async () => {
    vi.mocked(RequestModel.findByCheckoutKey).mockResolvedValue({ id: "r1", estimated_total_cents: 7000 });
    const data = await (await post(single)).json();
    expect(data).toMatchObject({ id: "r1", duplicate: true });
    expect(RequestModel.create).not.toHaveBeenCalled();
  });

  it("el carrito se guarda en un pedido con todas sus líneas", async () => {
    const data = await (await post(cart)).json();
    expect(data.total_cents).toBe(9200);
    const saved = vi.mocked(RequestModel.create).mock.calls[0][0];
    expect(saved).toMatchObject({ title: "Pedido de 3 macetas", color: "Varios colores", product_id: null });
    expect(saved.items).toHaveLength(2);
  });

  it("si cambió un precio responde 409 con «Recarga la página»", async () => {
    const response = await post({ ...cart, expected_total_cents: 9000 });
    expect(response.status).toBe(409);
    expect((await response.json()).error).toMatch(/Recarga la página/);
    expect(RequestModel.create).not.toHaveBeenCalled();
  });

  it("rechaza colores que la maceta no tiene y datos de entrega incompletos", async () => {
    expect((await post({ ...single, color: "Morado" })).status).toBe(400);
    const response = await post({ ...single, delivery: { ...delivery, reference: "" } });
    expect(response.status).toBe(400);
    expect((await response.json()).error).toMatch(/Referencia del lugar/);
  });

  it("la compra de una propuesta con IA guarda su imagen en el pedido", async () => {
    const PROPOSAL = "9c1f0a2b-0000-4000-8000-000000000000";
    vi.mocked(PersonalizationService.readyForOrder).mockResolvedValue({
      image: Buffer.from([1, 2, 3]),
      selection: { product_id: CONICA, color: "Tomate" },
      reason: "",
    });
    const response = await fetch(`${base}/checkout`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: "http://localhost:5173",
        Cookie: `plastimad_personalization=${"b".repeat(64)}`,
      },
      body: JSON.stringify({ ...single, personalization_id: PROPOSAL }),
    });
    expect(response.status).toBe(200);
    const analysis = vi.mocked(AnalysisModel.create).mock.calls[0][0];
    expect(analysis).toMatchObject({ context: "Personalización con IA", total_cents: 7000 });
    const saved = vi.mocked(RequestModel.create).mock.calls[0][0];
    expect(saved).toMatchObject({ title: "Pedido personalizado: Cónica", analysis_id: analysis.id });
    expect(vi.mocked(RequestEventModel.create).mock.calls[0][0].message).toContain("Incluye la propuesta que creaste con IA");
  });

  it("si la propuesta es de otra maceta o color, el pedido va sin imagen", async () => {
    vi.mocked(PersonalizationService.readyForOrder).mockResolvedValue({
      image: Buffer.from([1]),
      selection: { product_id: HEXA, color: "Tomate" },
      reason: "",
    });
    await post({ ...single, personalization_id: "9c1f0a2b-0000-4000-8000-000000000000" });
    expect(AnalysisModel.create).not.toHaveBeenCalled();
    expect(vi.mocked(RequestModel.create).mock.calls[0][0].title).toBe("Pedido: Cónica");
  });
});

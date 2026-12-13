import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../src/services/auth.service.js", () => ({ AuthService: { currentUser: vi.fn() } }));
vi.mock("../src/models/product.model.js", () => ({ ProductModel: { findFeatured: vi.fn() } }));

const { AuthService } = await import("../src/services/auth.service.js");
const { ProductModel } = await import("../src/models/product.model.js");
const { brochurePlanter } = await import("../src/services/storefront.service.js");
const { createApp } = await import("../src/app.js");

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
  vi.mocked(AuthService.currentUser).mockResolvedValue(null);
});

describe("API de la portada", () => {
  it("sin producto destacado devuelve la Semiesférica de respaldo", async () => {
    vi.mocked(ProductModel.findFeatured).mockResolvedValue(null);
    const response = await fetch(`${base}/storefront`);
    expect(response.status).toBe(200);
    const data = await response.json();
    expect(data.published).toBe(false);
    expect(data.product.name).toBe("Semiesférica");
    expect(data.product.colors).toEqual(brochurePlanter.colors);
  });

  it("con producto destacado lo devuelve publicado", async () => {
    vi.mocked(ProductModel.findFeatured).mockResolvedValue({ ...brochurePlanter, name: "Cónica", featured: true });
    const data = await (await fetch(`${base}/storefront`)).json();
    expect(data).toMatchObject({ published: true, product: { name: "Cónica" } });
  });
});

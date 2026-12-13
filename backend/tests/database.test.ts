import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { User } from "../src/types/user.js";

vi.mock("../src/services/auth.service.js", () => ({ AuthService: { currentUser: vi.fn() } }));
vi.mock("../src/config/db.js", () => ({ getPool: vi.fn(), transaction: vi.fn() }));
vi.mock("../src/models/database.model.js", () => ({
  DatabaseModel: { version: vi.fn(), count: vi.fn(), columns: vi.fn(), latest: vi.fn() },
}));

const { AuthService } = await import("../src/services/auth.service.js");
const { DatabaseModel } = await import("../src/models/database.model.js");
const { createApp } = await import("../src/app.js");

const admin = { id: "a1ecfd22-c558-4dcc-955d-19a9cbcbaa5d", name: "Admin", role: "administrator", active: true } as User;
const customer = { ...admin, role: "customer" } as User;

let server: Server;
let base = "";
beforeAll(async () => {
  server = createApp().listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/database`;
});
afterAll(() => server.close());
beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(AuthService.currentUser).mockResolvedValue(admin);
  vi.mocked(DatabaseModel.version).mockResolvedValue("10.11.6-MariaDB");
  vi.mocked(DatabaseModel.count).mockResolvedValue(3);
  vi.mocked(DatabaseModel.columns).mockResolvedValue([{ column_name: "id", data_type: "char" }]);
  vi.mocked(DatabaseModel.latest).mockResolvedValue([{ id: "p1", colors: '["Tomate","Celeste"]', price_cents: 3500 }]);
});

describe("visor de la base de datos", () => {
  it("solo para el administrador", async () => {
    vi.mocked(AuthService.currentUser).mockResolvedValue(customer);
    expect((await fetch(base)).status).toBe(403);
    vi.mocked(AuthService.currentUser).mockResolvedValue(null);
    expect((await fetch(base)).status).toBe(401);
  });

  it("muestra las 12 tablas y hasta 50 productos, con JSON legible", async () => {
    const data = await (await fetch(base)).json();
    expect(data).toMatchObject({ engine: "MariaDB", table: "products", limit: 50 });
    expect(data.tables).toHaveLength(12);
    expect(data.rows[0].colors).toEqual(["Tomate", "Celeste"]);
    expect(DatabaseModel.latest).toHaveBeenCalledWith("products", expect.arrayContaining(["price_cents"]), 50);
  });

  it("nunca muestra contraseñas ni sesiones", async () => {
    await fetch(`${base}?table=users`);
    expect(vi.mocked(DatabaseModel.latest).mock.calls[0][1]).not.toContain("password_hash");
    const sessions = await (await fetch(`${base}?table=sessions`)).json();
    expect(sessions.rows).toEqual([]);
    expect(sessions.tables.find((t: { name: string }) => t.name === "sessions").browsable).toBe(false);
  });

  it("rechaza tablas fuera de la lista y cualquier cambio", async () => {
    const bad = await fetch(`${base}?table=users;DROP TABLE users`);
    expect(bad.status).toBe(400);
    expect((await bad.json()).error).toBe("Tabla no disponible.");
    const write = await fetch(base, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: "http://localhost:5173" },
      body: "{}",
    });
    expect(write.status).toBe(405);
    expect((await write.json()).error).toBe("Consulta de solo lectura.");
  });
});

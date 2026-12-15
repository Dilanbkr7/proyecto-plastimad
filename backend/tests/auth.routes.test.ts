import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { User } from "../src/types/user.js";

// Sin base de datos: se reemplazan los servicios por dobles de prueba.
vi.mock("../src/services/auth.service.js", () => ({
  AuthService: {
    currentUser: vi.fn(),
    createUser: vi.fn(),
    authenticate: vi.fn(),
    startSession: vi.fn(),
    endSession: vi.fn(),
    changePassword: vi.fn(),
    updateProfile: vi.fn(),
    requestReset: vi.fn(),
    resetPassword: vi.fn(),
  },
}));
vi.mock("../src/services/mail.service.js", () => ({ assertEmailAvailable: vi.fn() }));
vi.mock("../src/services/user.service.js", () => ({
  UserService: { list: vi.fn(), update: vi.fn() },
}));
vi.mock("../src/services/rate-limit.service.js", () => ({ limit: vi.fn() }));

const { AuthService } = await import("../src/services/auth.service.js");
const { UserService } = await import("../src/services/user.service.js");
const { createApp } = await import("../src/app.js");

const customer: User = {
  id: "c8ecfd22-c558-4dcc-955d-19a9cbcbaa5d",
  name: "Ana",
  email: "ana@correo.com",
  phone: "",
  company: "",
  role: "customer",
  active: true,
  created_at: "2026-12-12T00:00:00.000Z",
};
const admin: User = { ...customer, id: "a0000000-0000-4000-8000-000000000000", role: "administrator" };
const TOKEN = "a".repeat(64);
const ORIGIN = "http://localhost:5173";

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

const post = (path: string, body: unknown, headers: Record<string, string> = {}) =>
  fetch(`${base}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: ORIGIN, ...headers },
    body: JSON.stringify(body),
  });

describe("API de cuentas", () => {
  it("registra un cliente, abre la sesión y entrega la cookie", async () => {
    vi.mocked(AuthService.createUser).mockResolvedValue(customer);
    vi.mocked(AuthService.startSession).mockResolvedValue(TOKEN);
    const response = await post("/auth/register", {
      name: "Ana",
      email: "ANA@correo.com",
      password: "clavesegura123",
    });
    expect(response.status).toBe(200);
    expect((await response.json()).user.role).toBe("customer");
    expect(AuthService.createUser).toHaveBeenCalledWith({
      name: "Ana",
      email: "ana@correo.com",
      password: "clavesegura123",
    });
    const cookie = response.headers.get("set-cookie") ?? "";
    expect(cookie).toContain(`plastimad_session=${TOKEN}`);
    expect(cookie).toContain("HttpOnly");
  });

  it("rechaza cambios que no vienen del frontend configurado", async () => {
    const response = await post("/auth/login", {}, { Origin: "https://otro-sitio.com" });
    expect(response.status).toBe(403);
    expect((await response.json()).error).toMatch(/Origen/);
  });

  it("responde 400 con los campos a revisar", async () => {
    const response = await post("/auth/register", { name: "A", email: "x", password: "1" });
    expect(response.status).toBe(400);
    expect((await response.json()).error).toMatch(/^Revisa los campos/);
  });

  it("inicia sesión y devuelve el rol para decidir el panel", async () => {
    vi.mocked(AuthService.authenticate).mockResolvedValue(admin);
    vi.mocked(AuthService.startSession).mockResolvedValue(TOKEN);
    const response = await post("/auth/login", { email: admin.email, password: "x" });
    expect(response.status).toBe(200);
    expect((await response.json()).user).toEqual({
      id: admin.id,
      name: admin.name,
      role: "administrator",
      email: admin.email,
    });
  });

  it("devuelve user null sin sesión y el usuario con sesión", async () => {
    expect(await (await fetch(`${base}/auth/session`)).json()).toEqual({ user: null });
    vi.mocked(AuthService.currentUser).mockResolvedValue(customer);
    const response = await fetch(`${base}/auth/session`, {
      headers: { Cookie: `plastimad_session=${TOKEN}` },
    });
    expect((await response.json()).user.id).toBe(customer.id);
    expect(AuthService.currentUser).toHaveBeenLastCalledWith(TOKEN);
  });

  it("exige sesión para actualizar el perfil", async () => {
    const response = await post("/auth/profile", { name: "Ana" });
    expect(response.status).toBe(401);
  });

  it("solo el administrador consulta y gestiona cuentas", async () => {
    vi.mocked(AuthService.currentUser).mockResolvedValue(customer);
    expect((await fetch(`${base}/users`)).status).toBe(403);

    vi.mocked(AuthService.currentUser).mockResolvedValue(admin);
    vi.mocked(UserService.list).mockResolvedValue([customer, admin]);
    const list = await fetch(`${base}/users`);
    expect((await list.json()).users).toHaveLength(2);

    const update = await fetch(`${base}/users/${customer.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Origin: ORIGIN },
      body: JSON.stringify({ name: "Ana", active: false }),
    });
    expect(update.status).toBe(200);
    expect(UserService.update).toHaveBeenCalledWith(admin, customer.id, {
      name: "Ana",
      active: false,
    });
  });

  it("cierra la sesión y borra la cookie", async () => {
    const response = await post("/auth/logout", {}, { Cookie: `plastimad_session=${TOKEN}` });
    expect(response.status).toBe(200);
    expect(AuthService.endSession).toHaveBeenCalledWith(TOKEN);
    expect(response.headers.get("set-cookie")).toMatch(/plastimad_session=;/);
  });

  it("recuperar contraseña: envía el enlace o avisa que no hay cuenta", async () => {
    const response = await post("/auth/forgot", { email: "Ana@Correo.com" });
    expect(response.status).toBe(200);
    expect((await response.json()).message).toBe("Te enviamos un enlace a tu correo para crear una nueva contraseña.");
    expect(AuthService.requestReset).toHaveBeenCalledWith("ana@correo.com");
    const { HttpError } = await import("../src/utils/http-error.js");
    vi.mocked(AuthService.requestReset).mockRejectedValueOnce(
      new HttpError(404, "No hay una cuenta registrada con ese correo."),
    );
    const missing = await post("/auth/forgot", { email: "nadie@correo.com" });
    expect(missing.status).toBe(404);
    expect((await missing.json()).error).toBe("No hay una cuenta registrada con ese correo.");
  });

  it("restablece la contraseña con un token válido y 8 caracteres o más", async () => {
    const bad = await post("/auth/reset", { token: "123", password: "corta" });
    expect(bad.status).toBe(400);
    const ok = await post("/auth/reset", { token: TOKEN, password: "nuevaclave1234" });
    expect(ok.status).toBe(200);
    expect(AuthService.resetPassword).toHaveBeenCalledWith(TOKEN, "nuevaclave1234");
  });
});

import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { User } from "../src/types/user.js";

vi.mock("../src/services/auth.service.js", () => ({ AuthService: { currentUser: vi.fn() } }));
vi.mock("../src/services/rate-limit.service.js", () => ({ limit: vi.fn() }));
vi.mock("../src/config/db.js", () => ({ getPool: vi.fn(), transaction: vi.fn() }));
vi.mock("../src/models/feedback.model.js", () => ({
  FeedbackModel: { list: vi.fn(), findById: vi.fn(), create: vi.fn(), respond: vi.fn() },
}));

const { AuthService } = await import("../src/services/auth.service.js");
const { FeedbackModel } = await import("../src/models/feedback.model.js");
const { limit } = await import("../src/services/rate-limit.service.js");
const { parseFeedback } = await import("../src/utils/feedback-validation.js");
const { createApp } = await import("../src/app.js");

const customer = { id: "c8ecfd22-c558-4dcc-955d-19a9cbcbaa5d", name: "Ana", role: "customer", active: true } as User;
const admin = { ...customer, id: "a1ecfd22-c558-4dcc-955d-19a9cbcbaa5d", role: "administrator" } as User;
const ID = "7d1f1c2e-6a3b-4c5d-8e9f-0a1b2c3d4e5f";
const valid = { kind: "suggestion", subject: "Más colores", message: "Un color verde oliva." };

let server: Server;
let base = "";
beforeAll(async () => {
  server = createApp().listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/feedback`;
});
afterAll(() => server.close());
beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(AuthService.currentUser).mockResolvedValue(customer);
});
const send = (method: string, data: unknown, url = base) =>
  fetch(url, {
    method,
    headers: { "Content-Type": "application/json", Origin: "http://localhost:5173" },
    body: JSON.stringify(data),
  });

describe("reglas de quejas y sugerencias", () => {
  it("asunto de 3 a 20 y mensaje de 10 a 30 caracteres", () => {
    expect(parseFeedback(valid)).toEqual(valid);
    expect(() => parseFeedback({ ...valid, subject: "Hola, este asunto es largo" })).toThrow(/como máximo 20/);
    expect(() => parseFeedback({ ...valid, message: "Corto" })).toThrow(/al menos 10/);
    expect(() => parseFeedback({ ...valid, kind: "otro" })).toThrow(/queja o sugerencia/);
  });
});

describe("API de quejas y sugerencias", () => {
  it("pide sesión", async () => {
    vi.mocked(AuthService.currentUser).mockResolvedValue(null);
    expect((await fetch(base)).status).toBe(401);
  });

  it("el cliente ve solo las suyas y el administrador todas", async () => {
    vi.mocked(FeedbackModel.list).mockResolvedValue([]);
    await fetch(base);
    expect(FeedbackModel.list).toHaveBeenLastCalledWith({ admin: false, userId: customer.id });
    vi.mocked(AuthService.currentUser).mockResolvedValue(admin);
    await fetch(base);
    expect(FeedbackModel.list).toHaveBeenLastCalledWith({ admin: true, userId: admin.id });
  });

  it("registra un mensaje con límite de 20 por hora", async () => {
    vi.mocked(FeedbackModel.findById).mockResolvedValue({ id: ID, status: "open" } as never);
    const response = await send("POST", valid);
    expect(response.status).toBe(200);
    expect((await response.json()).feedback.status).toBe("open");
    expect(limit).toHaveBeenCalledWith(`feedback:${customer.id}`, 20, 3600);
    expect(vi.mocked(FeedbackModel.create).mock.calls[0][0]).toMatchObject({ user_id: customer.id, ...valid });
    expect((await send("POST", { ...valid, message: "x" })).status).toBe(400);
  });

  it("solo el administrador responde", async () => {
    const response = await send("PATCH", { status: "resolved", response: "Gracias" }, `${base}/${ID}`);
    expect(response.status).toBe(403);
    expect((await response.json()).error).toBe("Operación no permitida.");
  });

  it("guarda la respuesta; una resuelta ya no cambia", async () => {
    vi.mocked(AuthService.currentUser).mockResolvedValue(admin);
    vi.mocked(FeedbackModel.respond).mockResolvedValue(true);
    vi.mocked(FeedbackModel.findById).mockResolvedValue({ id: ID, status: "open" } as never);
    expect((await send("PATCH", { status: "resolved", response: "Lo revisamos." }, `${base}/${ID}`)).status).toBe(200);
    expect(FeedbackModel.respond).toHaveBeenCalledWith(ID, "resolved", "Lo revisamos.");
    expect((await send("PATCH", { status: "reviewing", response: "Lo revisamos." }, `${base}/${ID}`)).status).toBe(400);
    vi.mocked(FeedbackModel.respond).mockResolvedValue(false);
    const closed = await send("PATCH", { status: "open", response: "Otra vez" }, `${base}/${ID}`);
    expect(closed.status).toBe(409);
    expect((await closed.json()).error).toBe("Este mensaje ya está resuelto y no se puede modificar.");
    vi.mocked(FeedbackModel.findById).mockResolvedValue(null);
    expect((await send("PATCH", { status: "open", response: "Hola" }, `${base}/${ID}`)).status).toBe(404);
    expect((await send("PATCH", { status: "cerrada", response: "Hola" }, `${base}/${ID}`)).status).toBe(400);
  });
});

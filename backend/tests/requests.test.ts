import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { User } from "../src/types/user.js";

vi.mock("../src/services/auth.service.js", () => ({ AuthService: { currentUser: vi.fn() } }));
vi.mock("../src/services/rate-limit.service.js", () => ({ limit: vi.fn() }));
vi.mock("../src/config/db.js", () => ({
  getPool: vi.fn(),
  transaction: (work: (db: unknown) => unknown) => work({}),
}));
vi.mock("../src/models/request.model.js", () => ({
  RequestModel: { list: vi.fn(), findForViewer: vi.fn(), findForUpdate: vi.fn(), touch: vi.fn(), rate: vi.fn() },
}));
vi.mock("../src/models/request-event.model.js", () => ({
  RequestEventModel: { create: vi.fn(), listForRequest: vi.fn() },
}));

const { AuthService } = await import("../src/services/auth.service.js");
const { RequestModel } = await import("../src/models/request.model.js");
const { RequestEventModel } = await import("../src/models/request-event.model.js");
const { canTransition, requestTransitions } = await import("../src/utils/request-rules.js");
const { parseRequestUpdate } = await import("../src/utils/request-validation.js");
const { createApp } = await import("../src/app.js");

const customer = {
  id: "c8ecfd22-c558-4dcc-955d-19a9cbcbaa5d",
  name: "Ana",
  email: "ana@correo.com",
  role: "customer",
  active: true,
} as User;
const admin = { ...customer, id: "a1ecfd22-c558-4dcc-955d-19a9cbcbaa5d", role: "administrator" } as User;
const ID = "5b1f1c2e-6a3b-4c5d-8e9f-0a1b2c3d4e5f";
const locked = (status: string, rating: number | null = null) => ({
  id: ID,
  status,
  payment_method: "cod",
  rating,
});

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
});

const patch = (data: unknown, id = ID) =>
  fetch(`${base}/requests/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Origin: "http://localhost:5173" },
    body: JSON.stringify(data),
  });
const errorOf = async (response: Response) => (await response.json()).error as string;

describe("reglas de estados", () => {
  it("el administrador sigue el flujo Recibido → Confirmado → Enviado → Entregado", () => {
    expect(canTransition("administrator", "new", "confirmed")).toBe(true);
    expect(canTransition("administrator", "confirmed", "shipped")).toBe(true);
    expect(canTransition("administrator", "shipped", "delivered")).toBe(true);
    expect(canTransition("administrator", "delivered", "shipped")).toBe(false);
    expect(canTransition("administrator", "new", "delivered")).toBe(false);
    expect(requestTransitions.cancelled).toEqual([]);
  });
  it("el cliente solo cancela antes del envío", () => {
    expect(canTransition("customer", "new", "cancelled")).toBe(true);
    expect(canTransition("customer", "confirmed", "cancelled")).toBe(true);
    expect(canTransition("customer", "shipped", "cancelled")).toBe(false);
    expect(canTransition("customer", "new", "confirmed")).toBe(false);
  });
  it("valida mensaje, estado y calificación", () => {
    expect(() => parseRequestUpdate({ status: "perdido" })).toThrow(/estado no válido/);
    expect(() => parseRequestUpdate({ rating: 6 })).toThrow(/1 a 5/);
    expect(() => parseRequestUpdate({ message: "x".repeat(3001) })).toThrow(/3000/);
    expect(parseRequestUpdate({ message: "  Hola  " })).toEqual({ message: "Hola", internal: false });
  });
});

describe("API de pedidos y mensajes", () => {
  it("pide sesión y no permite crear pedidos desde aquí", async () => {
    vi.mocked(AuthService.currentUser).mockResolvedValue(null);
    expect((await fetch(`${base}/requests`)).status).toBe(401);
    vi.mocked(AuthService.currentUser).mockResolvedValue(customer);
    const response = await fetch(`${base}/requests`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: "http://localhost:5173" },
      body: "{}",
    });
    expect(response.status).toBe(404);
  });

  it("el cliente ve solo sus pedidos y el administrador todos", async () => {
    vi.mocked(RequestModel.list).mockResolvedValue([]);
    await fetch(`${base}/requests`);
    expect(RequestModel.list).toHaveBeenLastCalledWith({ admin: false, userId: customer.id });
    vi.mocked(AuthService.currentUser).mockResolvedValue(admin);
    await fetch(`${base}/requests`);
    expect(RequestModel.list).toHaveBeenLastCalledWith({ admin: true, userId: admin.id });
  });

  it("detalle: 404 si no es suyo y oculta notas internas al cliente", async () => {
    vi.mocked(RequestModel.findForViewer).mockResolvedValue(null);
    const missing = await fetch(`${base}/requests/${ID}`);
    expect(missing.status).toBe(404);
    expect(await errorOf(missing)).toBe("Solicitud no encontrada.");
    vi.mocked(RequestModel.findForViewer).mockResolvedValue({ id: ID } as never);
    vi.mocked(RequestEventModel.listForRequest).mockResolvedValue([]);
    expect((await fetch(`${base}/requests/${ID}`)).status).toBe(200);
    expect(RequestEventModel.listForRequest).toHaveBeenCalledWith(ID, false);
    expect((await fetch(`${base}/requests/no-es-uuid`)).status).toBe(400);
  });

  it("guarda un mensaje del cliente en la conversación", async () => {
    vi.mocked(RequestModel.findForUpdate).mockResolvedValue(locked("confirmed") as never);
    expect((await patch({ message: "¿A qué hora llega?" })).status).toBe(200);
    expect(RequestModel.touch).toHaveBeenCalledWith(ID, null, {});
    expect(vi.mocked(RequestEventModel.create).mock.calls[0][0]).toMatchObject({
      message: "¿A qué hora llega?",
      status: null,
      internal: false,
      system: false,
    });
  });

  it("exige mensaje o estado y reserva las notas internas al administrador", async () => {
    expect(await errorOf(await patch({ message: "  " }))).toBe("Escribe un mensaje o selecciona un estado.");
    const internal = await patch({ message: "Nota", internal: true });
    expect(internal.status).toBe(403);
  });

  it("el administrador avanza el estado con «Estado actualizado.»", async () => {
    vi.mocked(AuthService.currentUser).mockResolvedValue(admin);
    vi.mocked(RequestModel.findForUpdate).mockResolvedValue(locked("new") as never);
    expect((await patch({ status: "confirmed", message: "" })).status).toBe(200);
    expect(RequestModel.touch).toHaveBeenCalledWith(ID, "confirmed", {});
    expect(vi.mocked(RequestEventModel.create).mock.calls[0][0]).toMatchObject({
      message: "Estado actualizado.",
      status: "confirmed",
    });
    const skip = await patch({ status: "delivered" });
    expect(skip.status).toBe(409);
    expect(await errorOf(skip)).toBe("Ese cambio de estado no está permitido.");
  });

  it("el cliente cancela antes del envío, pero no después ni sobre un cancelado", async () => {
    vi.mocked(RequestModel.findForUpdate).mockResolvedValue(locked("new") as never);
    expect((await patch({ status: "cancelled" })).status).toBe(200);
    vi.mocked(RequestModel.findForUpdate).mockResolvedValue(locked("shipped") as never);
    expect((await patch({ status: "cancelled" })).status).toBe(409);
    vi.mocked(RequestModel.findForUpdate).mockResolvedValue(locked("cancelled") as never);
    const closed = await patch({ message: "Hola" });
    expect(closed.status).toBe(409);
    expect(await errorOf(closed)).toMatch(/ya está finalizado/);
  });

  it("un pedido entregado queda cerrado para el cliente y el administrador", async () => {
    vi.mocked(RequestModel.findForUpdate).mockResolvedValue(locked("delivered") as never);
    expect((await patch({ message: "Hola" })).status).toBe(409);
    vi.mocked(AuthService.currentUser).mockResolvedValue(admin);
    expect((await patch({ message: "Hola" })).status).toBe(409);
    expect((await patch({ status: "shipped" })).status).toBe(409);
    expect(RequestEventModel.create).not.toHaveBeenCalled();
  });

  it("calificación: solo el cliente, al entregarse y una sola vez", async () => {
    vi.mocked(RequestModel.findForUpdate).mockResolvedValue(locked("shipped") as never);
    expect(await errorOf(await patch({ rating: 4 }))).toBe("Podrás calificar cuando el pedido llegue.");
    vi.mocked(RequestModel.findForUpdate).mockResolvedValue(locked("delivered", 5) as never);
    expect(await errorOf(await patch({ rating: 4 }))).toBe("Ya calificaste este pedido. ¡Gracias!");
    vi.mocked(RequestModel.findForUpdate).mockResolvedValue(locked("delivered") as never);
    expect((await patch({ rating: 3 })).status).toBe(200);
    expect(RequestModel.rate).toHaveBeenCalledWith(ID, 3, {});
    expect(vi.mocked(RequestEventModel.create).mock.calls[0][0]).toMatchObject({
      message: "El cliente calificó el pedido: ★★★☆☆ (3 de 5).",
      system: true,
    });
    vi.mocked(AuthService.currentUser).mockResolvedValue(admin);
    expect((await patch({ rating: 5 })).status).toBe(403);
  });
});

import { afterEach, describe, expect, it, vi } from "vitest";
import { api, OFFLINE_MESSAGE, SESSION_ENDED, WAKING_MESSAGE } from "../services/api";

afterEach(() => vi.unstubAllGlobals());

describe("conexión con el servidor", () => {
  it("sin conexión muestra un mensaje claro en español", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("Failed to fetch"); }));
    await expect(api("requests")).rejects.toThrow(OFFLINE_MESSAGE);
  });

  it("si el servidor está arrancando (respuesta no JSON) lo explica", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("<html>502</html>", { status: 502 })));
    await expect(api("requests")).rejects.toThrow(WAKING_MESSAGE);
  });

  it("si la sesión terminó (401) avisa a la página para pedir iniciar sesión", async () => {
    const ended = vi.fn();
    window.addEventListener(SESSION_ENDED, ended);
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ error: "Inicia sesión para continuar." }), { status: 401 })));
    await expect(api("requests")).rejects.toThrow("Inicia sesión para continuar.");
    expect(ended).toHaveBeenCalledTimes(1);
    await expect(api("auth/login", "POST", {})).rejects.toThrow();
    expect(ended).toHaveBeenCalledTimes(1);
    window.removeEventListener(SESSION_ENDED, ended);
  });
});

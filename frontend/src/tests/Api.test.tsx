import { afterEach, describe, expect, it, vi } from "vitest";
import { api, OFFLINE_MESSAGE, WAKING_MESSAGE } from "../services/api";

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
});

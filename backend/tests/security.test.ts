import { describe, expect, it } from "vitest";
import { digest, DUMMY_HASH, hashPassword, token, verifyPassword } from "../src/utils/security.js";

describe("seguridad de contraseñas y tokens", () => {
  it("guarda la contraseña con scrypt y sal, nunca en texto", async () => {
    const hash = await hashPassword("clavesegura123");
    expect(hash).toMatch(/^scrypt:[a-f0-9]{32}:[a-f0-9]{128}$/);
    expect(hash).not.toContain("clavesegura123");
    expect(await hashPassword("clavesegura123")).not.toBe(hash);
  });

  it("verifica solo la contraseña correcta", async () => {
    const hash = await hashPassword("clavesegura123");
    expect(await verifyPassword("clavesegura123", hash)).toBe(true);
    expect(await verifyPassword("otra-clave-123", hash)).toBe(false);
    expect(await verifyPassword("clavesegura123", DUMMY_HASH)).toBe(false);
    expect(await verifyPassword("x", "formato-invalido")).toBe(false);
  });

  it("genera tokens de 64 caracteres y su hash SHA-256", () => {
    const value = token();
    expect(value).toMatch(/^[a-f0-9]{64}$/);
    expect(digest(value)).toMatch(/^[a-f0-9]{64}$/);
    expect(digest(value)).not.toBe(value);
  });
});

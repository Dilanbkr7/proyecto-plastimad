import { describe, expect, it } from "vitest";
import {
  parseLogin,
  parseProfile,
  parseRegistration,
  parseUserUpdate,
  parseUuid,
} from "../src/utils/validation.js";

describe("validación de cuentas", () => {
  it("normaliza el registro: recorta el nombre y pasa el correo a minúsculas", () => {
    expect(
      parseRegistration({ name: "  Ana  ", email: " Ana@Correo.COM ", password: "clavesegura123" }),
    ).toEqual({ name: "Ana", email: "ana@correo.com", password: "clavesegura123" });
  });

  it("exige una contraseña de al menos 8 caracteres", () => {
    expect(() =>
      parseRegistration({ name: "Ana", email: "ana@correo.com", password: "corta" }),
    ).toThrow(/al menos 8 caracteres/);
  });

  it("acepta una contraseña de 8 caracteres", () => {
    expect(parseRegistration({ name: "Ana", email: "ana@correo.com", password: "clave123" }).password).toBe("clave123");
    expect(() => parseRegistration({ name: "Ana", email: "ana@correo.com", password: "clave12" })).toThrow(/al menos 8/);
  });

  it("rechaza correos no válidos y nombres demasiado cortos", () => {
    expect(() => parseRegistration({ name: "A", email: "ana", password: "clavesegura123" })).toThrow(
      /Nombre: .*Correo electrónico:/,
    );
  });

  it("el inicio de sesión acepta cualquier contraseña no vacía", () => {
    expect(parseLogin({ email: "ana@correo.com", password: "x" }).password).toBe("x");
    expect(() => parseLogin({ email: "ana@correo.com", password: "" })).toThrow();
  });

  it("el perfil permite teléfono y empresa vacíos", () => {
    expect(parseProfile({ name: "Ana" })).toEqual({ name: "Ana", phone: "", company: "" });
  });

  it("la gestión de usuarios exige active booleano y un id UUID", () => {
    expect(() => parseUserUpdate({ name: "Ana", active: "si" })).toThrow(/Estado/);
    expect(() => parseUuid("123")).toThrow(/id/);
    expect(parseUuid("c8ecfd22-c558-4dcc-955d-19a9cbcbaa5d")).toBe(
      "c8ecfd22-c558-4dcc-955d-19a9cbcbaa5d",
    );
  });
});

import { describe, expect, it } from "vitest";
import {
  descriptionProblem,
  duplicateOf,
  nameProblem,
  normalizeName,
} from "../src/utils/product-rules.js";
import { imageType, isGlb, parseProduct } from "../src/utils/product-validation.js";

const base = {
  name: "Cuadrada alta",
  description: "Una maceta sobria de líneas limpias.",
  category: "Macetas",
  colors: ["Negro carbón"],
  sizes: ["Mediana"],
  model_url: "",
  image_url: "",
  active: true,
  demo: false,
};

describe("reglas del catálogo", () => {
  it("normaliza tildes, mayúsculas y espacios", () => {
    expect(normalizeName("  CÓNICA   Alta ")).toBe("conica alta");
  });

  it("detecta nombres repetidos aunque cambien tildes o mayúsculas", () => {
    const list = [{ id: "a", name: "Cónica" }];
    expect(duplicateOf("conica ", list)?.id).toBe("a");
    expect(duplicateOf("CÓNICA", list, "a")).toBeUndefined();
    expect(duplicateOf("Hexagonal", list)).toBeUndefined();
  });

  it("solo acepta los colores de PLASTIMAD: Negro carbón, Tomate y Celeste", () => {
    const input = { ...base, price_cents: 3500 };
    expect(parseProduct({ ...input, colors: ["Negro carbón", "Tomate", "Celeste"] }).colors).toHaveLength(3);
    expect(() => parseProduct({ ...input, colors: ["Verde naturaleza"] })).toThrow();
  });

  it("acepta nombres reales", () => {
    for (const name of ["Cónica", "Cuadrada alta", "Maceta 2-en-1 (XL)"])
      expect(nameProblem(name), name).toBeNull();
  });

  it("rechaza nombres sin sentido o muy largos", () => {
    for (const name of ["", "ab", "Pruebaaaaaaa", "x".repeat(61), "1234", "<script>", "Palabra" + "x".repeat(30)])
      expect(nameProblem(name), name).not.toBeNull();
  });

  it("valida la descripción", () => {
    expect(descriptionProblem("corta")).not.toBeNull();
    expect(descriptionProblem("a b ".repeat(300))).not.toBeNull();
    expect(descriptionProblem("Una maceta sobria de líneas limpias.")).toBeNull();
    expect(descriptionProblem("Una maceta hermosaaaaaaa para todos")).not.toBeNull();
  });

  it("precio máximo de 300 dólares por unidad", () => {
    expect(parseProduct({ ...base, price_cents: 30000 }).price_cents).toBe(30000);
    expect(() => parseProduct({ ...base, price_cents: 30001 })).toThrow(/300/);
    expect(() => parseProduct({ ...base, price_cents: 0 })).toThrow(/price_cents/);
  });

  it("solo acepta fotos y modelos de las carpetas del sistema o subidos al panel", () => {
    expect(parseProduct({ ...base, price_cents: 100, model_url: "/models/coleccion/conica.glb" }).model_url).toBe(
      "/models/coleccion/conica.glb",
    );
    expect(() => parseProduct({ ...base, price_cents: 100, image_url: "https://otro.com/x.png" })).toThrow(
      /image_url/,
    );
  });

  it("reconoce GLB y fotos por su contenido", () => {
    const glb = new Uint8Array(20);
    const view = new DataView(glb.buffer);
    view.setUint32(0, 0x46546c67, true);
    view.setUint32(4, 2, true);
    view.setUint32(8, 20, true);
    view.setUint32(16, 0x4e4f534a, true);
    expect(isGlb(glb)).toBe(true);
    expect(isGlb(new Uint8Array(20))).toBe(false);
    expect(imageType(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe("image/jpeg");
    expect(imageType(new TextEncoder().encode("RIFF0000WEBPVP8 "))).toBe("image/webp");
    expect(imageType(new TextEncoder().encode("<svg>"))).toBeNull();
  });
});

import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Product } from "../src/types/product.js";

vi.mock("../src/services/auth.service.js", () => ({ AuthService: { currentUser: vi.fn() } }));
vi.mock("../src/services/rate-limit.service.js", () => ({ limit: vi.fn() }));
vi.mock("../src/config/db.js", () => ({ getPool: vi.fn(), transaction: vi.fn() }));
vi.mock("../src/models/product.model.js", () => ({ ProductModel: { list: vi.fn(), findById: vi.fn() } }));
vi.mock("../src/models/personalization-job.model.js", () => ({
  PersonalizationJobModel: {
    deleteExpired: vi.fn(),
    create: vi.fn(),
    find: vi.fn(),
    setEvent: vi.fn(),
    fail: vi.fn(),
    ready: vi.fn(),
    claim: vi.fn(),
    release: vi.fn(),
  },
}));
vi.mock("../src/services/huggingface.service.js", async (original) => ({
  ...(await original<typeof import("../src/services/huggingface.service.js")>()),
  startEdit: vi.fn(),
  finishEdit: vi.fn(),
  hfEditor: vi.fn(() => ({ result: vi.fn(async () => [[{ image: { path: "/tmp/x.webp" } }]]) })),
}));

const { ProductModel } = await import("../src/models/product.model.js");
const { PersonalizationJobModel } = await import("../src/models/personalization-job.model.js");
const hf = await import("../src/services/huggingface.service.js");
const rules = await import("../src/utils/personalization-rules.js");
const { imageInfo } = await import("../src/utils/image-info.js");
const { GradioSpace } = await import("../src/services/gradio.js");
const { createApp } = await import("../src/app.js");

/** PNG mínimo válido de 40 × 30 (solo la cabecera, suficiente para reconocerlo). */
function png(width = 40, height = 30) {
  const b = Buffer.alloc(33);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(b);
  b.writeUInt32BE(13, 8);
  b.write("IHDR", 12, "ascii");
  b.writeUInt32BE(width, 16);
  b.writeUInt32BE(height, 20);
  return b;
}
function webp(width = 960, height = 720) {
  const b = Buffer.alloc(30);
  b.write("RIFF", 0, "ascii");
  b.write("WEBPVP8X", 8, "ascii");
  b.writeUIntLE(width - 1, 24, 3);
  b.writeUIntLE(height - 1, 27, 3);
  return b;
}
function jpeg(width = 800, height = 600) {
  return Buffer.from([0xff, 0xd8, 0xff, 0xc0, 0x00, 0x11, 0x08, height >> 8, height & 255, width >> 8, width & 255, 3, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
}

const ids = Object.keys(rules.personalizationProducts);
const products = ids.map(
  (id) =>
    ({
      id,
      name: rules.personalizationProducts[id],
      category: "Macetas",
      colors: ["Negro carbón", "Tomate", "Celeste"],
      image_url: `/images/coleccion/${rules.personalizationProducts[id]}.webp`,
      price_cents: 3500,
      active: true,
      demo: false,
    }) as Product,
);
const JOB = "9c1f0a2b-0000-4000-8000-000000000000";

let server: Server;
let base = "";
beforeAll(async () => {
  server = createApp().listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/personalization`;
});
afterAll(() => server.close());
beforeEach(() => {
  vi.clearAllMocks();
  vi.unstubAllEnvs();
  vi.stubEnv("HF_TOKEN", "hf_prueba");
  vi.mocked(ProductModel.list).mockResolvedValue(products);
  vi.mocked(PersonalizationJobModel.create).mockResolvedValue(true);
});

function form(photo: Buffer, type = "image/webp", extra: Record<string, string> = {}) {
  const body = new FormData();
  body.set("image", new Blob([new Uint8Array(photo)], { type }), "espacio");
  body.set("preference", JSON.stringify({ mode: "auto" }));
  body.set("excluded", "[]");
  body.set("consent", "true");
  for (const [k, v] of Object.entries(extra)) body.set(k, v);
  return fetch(base, { method: "POST", headers: { Origin: "http://localhost:5173" }, body });
}

describe("imágenes sin librerías", () => {
  it("reconoce PNG, WebP y JPG con su tamaño", () => {
    expect(imageInfo(png())).toEqual({ type: "image/png", width: 40, height: 30 });
    expect(imageInfo(webp())).toEqual({ type: "image/webp", width: 960, height: 720 });
    expect(imageInfo(jpeg())).toEqual({ type: "image/jpeg", width: 800, height: 600 });
    expect(imageInfo(Buffer.from("no es una imagen, solo texto"))).toBeNull();
  });
});

describe("reglas de la personalización", () => {
  it("el catálogo está completo con las 6 macetas y sus 3 colores", () => {
    const catalog = rules.buildPersonalizationCatalog(products);
    expect(catalog.complete).toBe(true);
    expect(catalog.colors.map((c) => c.name)).toEqual(["Negro carbón", "Tomate", "Celeste"]);
    expect(rules.buildPersonalizationCatalog([]).complete).toBe(false);
  });
  it("sigue usando la foto local aunque el producto se haya editado en el panel", () => {
    const edited = products.map((p) => ({ ...p, image_url: "/api/products/x/image", colors: [...p.colors, "Verde naturaleza"] }));
    const catalog = rules.buildPersonalizationCatalog(edited.slice(1));
    expect(catalog.complete).toBe(true);
    expect(catalog.candidates).toHaveLength(5);
    expect(catalog.candidates[0].references.map((r) => r.image_url)).toEqual(
      Array(3).fill(`/images/coleccion/${rules.personalizationProducts[ids[1]]}.webp`),
    );
  });
  it("si el cliente elige una maceta, la propuesta es de esa maceta", () => {
    const catalog = rules.buildPersonalizationCatalog(products);
    const only = rules.eligibleCandidates(catalog.candidates, { mode: "auto", product_id: ids[2] }, [ids[2]]);
    expect(only.map((c) => c.product.id)).toEqual([ids[2]]);
    const pref = { mode: "selected", color: "Celeste", product_id: ids[2] } as const;
    expect(rules.resolveProposal(catalog, { product_id: ids[2], color: "Celeste" }, pref, "/api/x")).not.toBeNull();
    expect(rules.resolveProposal(catalog, { product_id: ids[3], color: "Celeste" }, pref, "/api/x")).toBeNull();
  });
  it("excluye las macetas ya probadas y respeta el color elegido", () => {
    const { candidates } = rules.buildPersonalizationCatalog(products);
    const left = rules.eligibleCandidates(candidates, { mode: "selected", color: "Tomate" }, [ids[0]]);
    expect(left).toHaveLength(5);
    expect(left.every((c) => c.references.every((r) => r.color === "Tomate"))).toBe(true);
  });
  it("la propuesta toma nombre y precio del catálogo, no de la IA", () => {
    const catalog = rules.buildPersonalizationCatalog(products);
    const p = rules.resolveProposal(catalog, { product_id: ids[1], color: "Celeste" }, { mode: "auto" }, "/api/x");
    expect(p?.product.price_cents).toBe(3500);
    expect(rules.resolveProposal(catalog, { product_id: ids[1], color: "Verde" }, { mode: "auto" }, "/api/x")).toBeNull();
  });
  it("la instrucción pide una sola maceta sin cambiar el resto de la foto", () => {
    const { candidates } = rules.buildPersonalizationCatalog(products);
    const prompt = hf.editPrompt({ product_id: ids[1], color: "Tomate" }, candidates);
    expect(prompt).toContain("Add exactly ONE PLASTIMAD conica planter");
    expect(prompt).toContain("#bb5134");
  });
});

describe("cliente de Gradio (Hugging Face)", () => {
  it("envía el trabajo, lee el resultado y solo descarga del mismo Space", async () => {
    const origin = "https://ejemplo-qwen.hf.space";
    const transport = vi.fn(async (url: string | URL | Request) => {
      const u = String(url);
      if (u.endsWith("/gradio_api/call/infer")) return new Response(JSON.stringify({ event_id: "abc123" }));
      if (u.endsWith("/gradio_api/call/infer/abc123"))
        return new Response('event: complete\ndata: [[{"image":{"path":"/tmp/r.webp"}}]]\n\n');
      if (u.includes("/gradio_api/file=")) return new Response(new Uint8Array(webp()));
      return new Response("no", { status: 404 });
    });
    const space = new GradioSpace(origin, "hf_x", transport as typeof fetch);
    expect(await space.submit("infer", [])).toBe("abc123");
    const data = await space.result("infer", "abc123");
    expect(data).toEqual([[{ image: { path: "/tmp/r.webp" } }]]);
    expect(imageInfo(await space.download({ path: "/tmp/r.webp" }))?.type).toBe("image/webp");
    await expect(space.download({ url: "https://otro-sitio.com/file=/x" })).rejects.toMatchObject({ status: 502 });
    expect(() => new GradioSpace("https://evil.example.com", "")).toThrow();
  });
  it("traduce la cuota agotada a un mensaje claro", async () => {
    const space = new GradioSpace("https://ejemplo.hf.space", "", (async () =>
      new Response("You have exceeded your GPU quota", { status: 429 })) as unknown as typeof fetch);
    await expect(space.submit("infer", [])).rejects.toMatchObject({ status: 429 });
  });
});

describe("API de personalización", () => {
  it("sin HF_TOKEN no está disponible", async () => {
    vi.stubEnv("HF_TOKEN", "");
    const data = await (await fetch(base)).json();
    expect(data.available).toBe(false);
    expect(data.message).toMatch(/Pronto podrás personalizar/);
    expect(data.message).not.toMatch(/Hugging Face|Qwen/);
    expect((await form(webp())).status).toBe(503);
  });

  it("pide consentimiento y una foto válida", async () => {
    expect((await form(webp(), "image/webp", { consent: "false" })).status).toBe(400);
    expect((await form(Buffer.from("texto"), "image/webp")).status).toBe(400);
    expect((await form(webp(), "image/gif")).status).toBe(400);
  });

  it("envía la foto a Hugging Face con una maceta al azar y queda pendiente", async () => {
    vi.mocked(hf.startEdit).mockResolvedValue("evento1");
    const response = await form(webp());
    expect(response.status).toBe(200);
    expect(response.headers.get("set-cookie")).toMatch(/plastimad_personalization=/);
    const data = await response.json();
    expect(data.status).toBe("pending");
    const created = vi.mocked(PersonalizationJobModel.create).mock.calls[0][0];
    expect(ids).toContain(created.selection.product_id);
    expect(PersonalizationJobModel.setEvent).toHaveBeenCalledWith(data.id, "evento1");
  });

  it("respeta la maceta y el color elegidos por el cliente", async () => {
    vi.mocked(hf.startEdit).mockResolvedValue("evento2");
    const preference = JSON.stringify({ mode: "selected", color: "Tomate", product_id: ids[4] });
    expect((await form(webp(), "image/webp", { preference })).status).toBe(200);
    const created = vi.mocked(PersonalizationJobModel.create).mock.calls[0][0];
    expect(created.selection).toEqual({ product_id: ids[4], color: "Tomate" });
    const bad = JSON.stringify({ mode: "auto", product_id: "no-es-un-id" });
    expect((await form(webp(), "image/webp", { preference: bad })).status).toBe(400);
  });

  it("una propuesta en curso a la vez", async () => {
    vi.mocked(PersonalizationJobModel.create).mockResolvedValue(false);
    const response = await form(webp());
    expect(response.status).toBe(409);
    expect((await response.json()).error).toMatch(/Ya hay una propuesta en curso/);
  });

  it("modo simulado: no llama a Hugging Face", async () => {
    vi.stubEnv("HF_TOKEN", "");
    vi.stubEnv("HF_SIMULATE", "true");
    vi.mocked(PersonalizationJobModel.find).mockImplementation(async (id) => ({
      id,
      phase: "ready",
      source_image: null,
      result_image: webp(),
      preference: { mode: "auto" },
      excluded: [],
      selection: { product_id: ids[2], color: "Celeste" },
      reason: null,
      event_id: null,
      error_message: null,
    }));
    const data = await (await form(webp())).json();
    expect(data.status).toBe("ready");
    expect(data.proposal.product.id).toBe(ids[2]);
    expect(hf.startEdit).not.toHaveBeenCalled();
    expect(PersonalizationJobModel.ready).toHaveBeenCalled();
  });

  it("la consulta guarda la imagen cuando Hugging Face termina", async () => {
    const job = {
      id: JOB,
      phase: "generating" as const,
      source_image: null,
      result_image: null,
      preference: { mode: "auto" as const },
      excluded: [],
      selection: { product_id: ids[0], color: "Tomate" },
      reason: null,
      event_id: "evento1",
      error_message: null,
    };
    vi.mocked(PersonalizationJobModel.find)
      .mockResolvedValueOnce(job)
      .mockResolvedValueOnce({ ...job, phase: "ready", result_image: webp() });
    vi.mocked(PersonalizationJobModel.claim).mockResolvedValue(true);
    vi.mocked(hf.finishEdit).mockResolvedValue(webp());
    const cookie = "plastimad_personalization=" + "a".repeat(64);
    const data = await (await fetch(`${base}/${JOB}`, { headers: { Cookie: cookie } })).json();
    expect(data).toMatchObject({ status: "ready", proposal: { image_url: `/api/personalization/${JOB}/image` } });
    expect(PersonalizationJobModel.release).toHaveBeenCalledWith(JOB);
    expect((await fetch(`${base}/${JOB}`)).status).toBe(404);
  });
});

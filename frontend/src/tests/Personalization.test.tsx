import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { Route } from "react-router-dom";
import { PlanterPersonalization } from "../components/personalization/PlanterPersonalization";
import { VirtualAssistant } from "../components/storefront/VirtualAssistant";
import { brochurePlanter, planterCollection } from "../services/catalog";
import { buildPersonalizationCatalog } from "../services/personalization-rules";
import type { Product } from "../types/product";
import { customer, renderAt } from "./helpers";

const products: Product[] = planterCollection.map((p) => ({
  ...brochurePlanter,
  id: p.id,
  name: p.slug,
  category: "Macetas",
  price_cents: 3500,
  colors: ["Negro carbón", "Tomate", "Celeste"],
  image_url: `/images/coleccion/${p.slug}.webp`,
}));
const catalog = buildPersonalizationCatalog(products);
const JOB = "9c1f0a2b-0000-4000-8000-000000000000";

/** Simula la API: capacidades, propuesta pendiente y luego lista. */
function mockApi(available = true) {
  const calls: { url: string; method: string; body?: BodyInit | null }[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      calls.push({ url, method: init?.method || "GET", body: init?.body });
      if (url.endsWith("/api/personalization") && init?.method === "POST")
        return new Response(JSON.stringify({ status: "pending", id: JOB, message: "Estamos creando tu propuesta…" }));
      if (url.endsWith(`/api/personalization/${JOB}`))
        return new Response(
          JSON.stringify({
            status: "ready",
            proposal: {
              image_url: `/api/personalization/${JOB}/image`,
              product: products[1],
              selection: { product_id: products[1].id, color: "Tomate" },
              reason: "",
            },
          }),
        );
      if (url.includes("personalization"))
        return new Response(
          JSON.stringify({ available, message: available ? "Lista." : "La personalización con IA está lista para activar.", catalog }),
        );
      if (url.includes("auth/session")) return new Response(JSON.stringify({ user: customer }));
      return new Response(JSON.stringify({}));
    }),
  );
  return calls;
}

beforeEach(() => {
  vi.stubGlobal("URL", Object.assign(URL, { createObjectURL: () => "blob:foto", revokeObjectURL: () => {} }));
});

async function choosePhoto() {
  const input = await screen.findByLabelText("Fotografía de tu espacio");
  fireEvent.change(input, { target: { files: [new File(["x"], "patio.jpg", { type: "image/jpeg" })] } });
  fireEvent.load(await screen.findByAltText("Fotografía original de tu espacio"));
}

describe("Personaliza tu espacio", () => {
  it("sin IA activada lo indica y no deja generar", async () => {
    mockApi(false);
    renderAt("/", <Route path="/" element={<PlanterPersonalization />} />);
    expect(await screen.findByText("Pronto disponible")).toBeTruthy();
    await choosePhoto();
    expect((screen.getByRole("button", { name: /Personalizar mi espacio/ }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("rechaza archivos que no son JPG, PNG o WebP", async () => {
    mockApi();
    renderAt("/", <Route path="/" element={<PlanterPersonalization />} />);
    const input = await screen.findByLabelText("Fotografía de tu espacio");
    fireEvent.change(input, { target: { files: [new File(["x"], "a.gif", { type: "image/gif" })] } });
    expect((await screen.findByRole("alert")).textContent).toContain("JPG, PNG o WebP");
  });

  it("genera una propuesta con una maceta y permite comprarla", async () => {
    const calls = mockApi();
    renderAt("/", <Route path="/" element={<PlanterPersonalization />} />);
    await choosePhoto();
    fireEvent.click(screen.getByRole("radio", { name: products[1].name }));
    fireEvent.click(screen.getByRole("radio", { name: /Tomate/ }));
    expect(screen.queryByText(/Hugging Face|Qwen/)).toBeNull();
    const button = screen.getByRole("button", { name: /Personalizar mi espacio/ }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    fireEvent.click(screen.getByRole("checkbox", { name: /Autorizo a PLASTIMAD a usar esta foto/ }));
    fireEvent.click(button);
    expect(await screen.findByAltText("Propuesta personalizada para tu espacio", {}, { timeout: 4000 })).toBeTruthy();
    const post = calls.find((c) => c.url === "/api/personalization" && c.method === "POST");
    expect(JSON.parse(String((post?.body as FormData).get("preference")))).toEqual({
      mode: "selected",
      color: "Tomate",
      product_id: products[1].id,
    });
    expect(screen.getByRole("button", { name: /Generar otra propuesta/ })).toBeTruthy();
    const product = screen.getByText("LA MACETA DE TU PROPUESTA").closest("article")!;
    expect(within(product).getByRole("heading", { name: products[1].name })).toBeTruthy();
    expect(within(product).getByText("$35,00")).toBeTruthy();
    fireEvent.click(within(product).getByRole("button", { name: /Comprar esta maceta/ }));
    await waitFor(() => expect(screen.getByRole("dialog", { name: "Comprar la maceta recomendada" })).toBeTruthy());
  });
});

describe("Asistente PLASTIMAD", () => {
  it("responde con el catálogo y no ofrece OpenAI", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(JSON.stringify({ content: "Cónica: $35,00 por unidad.", mode: "catalog", notice: "Respuestas basadas en información publicada de PLASTIMAD." })),
      ),
    );
    renderAt("/", <Route path="/" element={<VirtualAssistant />} />);
    fireEvent.click(screen.getByRole("button", { name: /Asistente PLASTIMAD/ }));
    expect(screen.getByText("todas las macetas")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "¿Cuáles son los precios?" }));
    expect(await screen.findByText("Cónica: $35,00 por unidad.")).toBeTruthy();
    expect(screen.queryByText(/OpenAI/)).toBeNull();
  });
});

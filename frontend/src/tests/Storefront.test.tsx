import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { Route } from "react-router-dom";
import { chapterProgress, heroScrollProgress } from "../components/hero/hero-content";
import { collectionProducts } from "../components/storefront/PlanterCollection";
import { ShopPage } from "../pages/ShopPage";
import { addCartItem, cartStorageKey, normalizeCartItems } from "../services/cart";
import { brochurePlanter, planterCollection } from "../services/catalog";
import { cubicBezier, ease, scrollProgress } from "../services/motion";
import type { Product } from "../types/product";
import { personalizationOff, renderAt } from "./helpers";

const ID = (n: number) => `3cc67eb1-e5b8-4fc8-9d4f-10000000000${n}`;
const planter = (n: number, name: string, over: Partial<Product> = {}): Product => ({
  ...brochurePlanter,
  id: ID(n),
  name,
  price_cents: 2500 + n * 100,
  image_url: `/images/coleccion/${name.toLowerCase()}.webp`,
  ...over,
});
const added = planter(0, "Cuadrada", {
  id: "9f0c8a4e-1111-4222-8333-444455556666",
  image_url: "/api/products/9f0c8a4e-1111-4222-8333-444455556666/image?v=1",
});
const products = [added, planter(2, "Conica"), planter(1, "Semiesferica")];

/** Responde según la ruta pedida a la API. */
function mockApi(list: Product[] = products) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) =>
      new Response(
        JSON.stringify(
          url.includes("personalization")
            ? personalizationOff
            : url.includes("storefront")
            ? { product: brochurePlanter, published: false }
            : url.includes("auth/session")
              ? { user: null }
              : { products: list },
        ),
      ),
    ),
  );
}

beforeEach(() => {
  localStorage.clear();
  // jsdom no abre <dialog>: se simula como en el navegador.
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
    this.removeAttribute("open");
    this.dispatchEvent(new Event("close"));
  };
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: false,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
});

describe("carrito guardado en el navegador", () => {
  it("suma la misma maceta y color en una sola línea", () => {
    const item = { product_id: ID(1), color: "Tomate", quantity: 2 };
    expect(addCartItem(addCartItem([], item), item)).toEqual([{ ...item, quantity: 4 }]);
  });
  it("no deja pasar de 99 unidades por línea", () => {
    const item = { product_id: ID(1), color: "Tomate", quantity: 60 };
    expect(() => addCartItem([item], item)).toThrow("hasta 99 unidades");
  });
  it("descarta datos dañados", () => {
    expect(normalizeCartItems([{ product_id: "x", color: "Tomate", quantity: 1 }])).toEqual([]);
    expect(normalizeCartItems("no es lista")).toEqual([]);
  });
});

describe("orden de la colección", () => {
  it("primero las 6 base en su orden y después las nuevas con foto", () => {
    const result = collectionProducts([...products, planter(0, "Sin foto", { id: "9f0c8a4e-1111-4222-8333-000000000000", image_url: "" })]);
    expect(result.map((p) => p.name)).toEqual(["Semiesferica", "Conica", "Cuadrada"]);
    expect(planterCollection[0].id).toBe(ID(1));
  });
});

describe("animación con scroll", () => {
  it("cambia de escena solo en los tramos 26–34 % y 59–67 %", () => {
    expect(chapterProgress(0.1)).toBe(0);
    expect(chapterProgress(0.3)).toBeCloseTo(0.5);
    expect(chapterProgress(0.5)).toBe(1);
    expect(chapterProgress(0.63)).toBeCloseTo(1.5);
    expect(chapterProgress(0.9)).toBe(2);
  });
  it("mide el avance del hero y de cualquier sección", () => {
    expect(heroScrollProgress(-500, 3000, 1000)).toBeCloseTo(0.25);
    expect(heroScrollProgress(200, 3000, 1000)).toBe(0);
    expect(scrollProgress(100, 300, 200)).toBe(0.5);
  });
  it("las curvas empiezan en 0 y terminan en 1", () => {
    const curve = cubicBezier(0.43, -0.01, 0.14, 1);
    for (const f of [curve, ease.power1Out, ease.power2Out, ease.power2InOut]) {
      expect(f(0)).toBeCloseTo(0);
      expect(f(1)).toBeCloseTo(1);
    }
    expect(curve(0.5)).toBeGreaterThan(0.5);
  });
});

describe("tienda pública", () => {
  it("muestra el hero, la colección y las preguntas frecuentes", async () => {
    mockApi();
    renderAt("/", <Route path="/" element={<ShopPage />} />);
    expect(screen.getByRole("region", { name: /La colección PLASTIMAD/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Ver maceta Cónica" })).toBeTruthy();
    expect(await screen.findByText("TRES FORMAS DE HABITAR LO VERDE")).toBeTruthy();
    expect(screen.getByText(/Negro carbón, Tomate, Celeste\. Eliges el color al hacer tu pedido/)).toBeTruthy();
    expect(screen.getByRole("link", { name: "Ver carrito, 0 unidades" })).toBeTruthy();
  });

  it("la ficha cambia el color y agrega la maceta al carrito", async () => {
    mockApi();
    renderAt("/", <Route path="/" element={<ShopPage />} />);
    fireEvent.click(await screen.findByRole("button", { name: "Ver maceta Conica y sus colores" }));
    const ficha = screen.getByRole("dialog", { name: "Ficha de Conica" });
    expect(within(ficha).getByRole("heading", { name: "Maceta Conica" })).toBeTruthy();
    expect(within(ficha).getByRole("button", { name: "Ver en 3D" })).toBeTruthy();
    fireEvent.click(within(ficha).getByRole("button", { name: "Ver color Tomate" }));
    expect(within(ficha).getByText("Tomate", { selector: "legend strong" })).toBeTruthy();
    fireEvent.change(within(ficha).getByLabelText(/Cantidad/), { target: { value: "3" } });
    fireEvent.click(within(ficha).getByRole("button", { name: /Agregar al carrito/ }));
    expect(within(ficha).getByText(/Maceta agregada al carrito/)).toBeTruthy();
    const saved = JSON.parse(localStorage.getItem(cartStorageKey)!);
    expect(saved.items).toEqual([{ product_id: ID(2), color: "Tomate", quantity: 3 }]);
    await waitFor(() => expect(screen.getByRole("link", { name: "Ver carrito, 3 unidades" })).toBeTruthy());
  });

  it("abre la ficha al llegar desde el catálogo con ?producto", async () => {
    mockApi();
    renderAt(`/?producto=${ID(1)}&vista=producto`, <Route path="/" element={<ShopPage />} />);
    expect(await screen.findByRole("dialog", { name: "Ficha de Semiesferica" })).toBeTruthy();
  });

  it("avisa si la colección no carga", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ error: "Falla" }), { status: 500 })));
    renderAt("/", <Route path="/" element={<ShopPage />} />);
    await waitFor(() =>
      expect(screen.getAllByRole("alert").some((a) => a.textContent?.includes("No pudimos cargar la colección."))).toBe(true),
    );
  });
});

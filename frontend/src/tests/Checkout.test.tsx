import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { Route } from "react-router-dom";
import { CartPage } from "../pages/CartPage";
import { ShopPage } from "../pages/ShopPage";
import { cartStorageKey } from "../services/cart";
import { brochurePlanter } from "../services/catalog";
import { deliveryIssues } from "../services/checkout-rules";
import type { Product } from "../types/product";
import { customer, personalizationOff, renderAt } from "./helpers";

const CONICA = "3cc67eb1-e5b8-4fc8-9d4f-100000000002";
const HEXA = "3cc67eb1-e5b8-4fc8-9d4f-100000000003";
const REVISION = "11111111-2222-4333-8444-555555555555";
const product = (id: string, name: string, price_cents: number): Product => ({
  ...brochurePlanter,
  id,
  name,
  price_cents,
  image_url: `/images/coleccion/${name.toLowerCase()}.webp`,
});
const products = [product(CONICA, "Conica", 3500), product(HEXA, "Hexagonal", 2200)];

/** Simula la API: sesión, productos y la compra (que responde con `checkout`). */
function mockApi(user: unknown, checkout: { status?: number; body: unknown } = { body: { id: "9c1f0a2b-0000-4000-8000-000000000000", total_cents: 9200 } }) {
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    const body = url.includes("auth/session")
      ? { user }
      : url.includes("personalization")
        ? personalizationOff
        : url.includes("storefront")
        ? { product: brochurePlanter, published: false }
        : url.includes("checkout")
          ? checkout.body
          : { products };
    const status = url.includes("checkout") ? (checkout.status ?? 200) : 200;
    void init;
    return new Response(JSON.stringify(body), { status });
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

function fillDelivery() {
  fireEvent.change(screen.getByLabelText("Teléfono de contacto"), { target: { value: "0991234567" } });
  fireEvent.change(screen.getByLabelText("Ciudad o sector"), { target: { value: "Quito" } });
  fireEvent.change(screen.getByLabelText("Dirección de entrega"), {
    target: { value: "Av. Amazonas N24 y Colón, edificio Azul" },
  });
  fireEvent.change(screen.getByLabelText("Referencia del lugar"), { target: { value: "Frente al parque" } });
}

beforeEach(() => {
  localStorage.setItem(
    cartStorageKey,
    JSON.stringify({
      revision: REVISION,
      items: [
        { product_id: CONICA, color: "Tomate", quantity: 2 },
        { product_id: HEXA, color: "Negro carbón", quantity: 1 },
      ],
    }),
  );
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
    this.removeAttribute("open");
    this.dispatchEvent(new Event("close"));
  };
  vi.stubGlobal("matchMedia", (query: string) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} }));
  vi.stubGlobal("IntersectionObserver", class { observe() {} disconnect() {} });
});

describe("reglas de entrega en el formulario", () => {
  it("son las mismas del servidor", () => {
    expect(deliveryIssues({ full_name: "An", phone: "12", city: "Q", address: "x", reference: "y" })).toHaveLength(5);
  });
});

describe("página del carrito", () => {
  it("muestra cada línea con su subtotal y el total con los precios actuales", async () => {
    mockApi(customer);
    renderAt("/carrito", <Route path="/carrito" element={<CartPage />} />);
    expect(await screen.findByRole("heading", { name: "Maceta Conica" })).toBeTruthy();
    expect(screen.getByText("3 unidades")).toBeTruthy();
    expect(screen.getByText("$70,00")).toBeTruthy();
    expect(screen.getByText("$92,00")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Cantidad de Conica, Tomate"), { target: { value: "3" } });
    expect(await screen.findByText("$127,00")).toBeTruthy();
    fireEvent.click(screen.getAllByRole("button", { name: "Eliminar" })[1]);
    await waitFor(() => expect(screen.queryByRole("heading", { name: "Maceta Hexagonal" })).toBeNull());
  });

  it("confirma la compra de todo el carrito y lo vacía", async () => {
    const fetchMock = mockApi(customer);
    renderAt("/carrito", <Route path="/carrito" element={<CartPage />} />);
    fireEvent.click(await screen.findByRole("button", { name: /Finalizar compra/ }));
    await screen.findByLabelText("Teléfono de contacto");
    fillDelivery();
    fireEvent.click(screen.getByRole("button", { name: /Confirmar pedido contraentrega/ }));
    expect(await screen.findByRole("heading", { name: "¡Gracias por tu compra!" })).toBeTruthy();
    const call = fetchMock.mock.calls.find(([url]) => String(url).includes("checkout"))!;
    const sent = JSON.parse(String(call[1]!.body));
    expect(sent).toMatchObject({
      checkout_key: REVISION,
      payment_method: "cod",
      expected_total_cents: 9200,
      delivery: { full_name: customer.name, city: "Quito" },
    });
    expect(sent.items).toHaveLength(2);
    expect(JSON.parse(localStorage.getItem(cartStorageKey)!).items).toEqual([]);
  });

  it("si cambió un precio muestra el aviso del servidor", async () => {
    mockApi(customer, { status: 409, body: { error: "El precio de un producto cambió. Recarga la página y revisa el nuevo total antes de confirmar." } });
    renderAt("/carrito?comprar=1", <Route path="/carrito" element={<CartPage />} />);
    await screen.findByLabelText("Teléfono de contacto");
    fillDelivery();
    fireEvent.click(screen.getByRole("button", { name: /Confirmar pedido contraentrega/ }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/Recarga la página/);
  });

  it("avisa un teléfono inválido antes de enviar", async () => {
    const fetchMock = mockApi(customer);
    renderAt("/carrito?comprar=1", <Route path="/carrito" element={<CartPage />} />);
    await screen.findByLabelText("Teléfono de contacto");
    fillDelivery();
    fireEvent.change(screen.getByLabelText("Teléfono de contacto"), { target: { value: "099123456" } });
    fireEvent.submit(screen.getByRole("button", { name: /Confirmar pedido/ }).closest("form")!);
    expect((await screen.findByRole("alert")).textContent).toBe("El teléfono debe tener 10 dígitos, solo números (por ejemplo 0991234567).");
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes("checkout"))).toBe(false);
  });

  it("el carrito vacío invita a la colección", () => {
    localStorage.clear();
    mockApi(null);
    renderAt("/carrito", <Route path="/carrito" element={<CartPage />} />);
    expect(screen.getByRole("heading", { name: "Tu carrito está esperando una nueva idea." })).toBeTruthy();
  });
});

describe("«Comprar ahora» en la ficha", () => {
  it("sin sesión pide crear cuenta y vuelve a la compra", async () => {
    mockApi(null);
    renderAt("/", <Route path="/" element={<ShopPage />} />);
    fireEvent.click(await screen.findByRole("button", { name: "Ver maceta Conica y sus colores" }));
    const ficha = screen.getByRole("dialog", { name: "Ficha de Conica" });
    fireEvent.click(within(ficha).getByRole("button", { name: /Comprar ahora/ }));
    const link = await within(ficha).findByRole("link", { name: /Crear cuenta y continuar/ });
    const next = decodeURIComponent(link.getAttribute("href")!.split("next=")[1]);
    expect(next).toContain(`producto=${CONICA}`);
    expect(next).toContain("comprar=1");
  });

  it("un administrador ve que debe comprar con una cuenta de cliente", async () => {
    mockApi({ ...customer, role: "administrator", email: "dilan@plastimad.com" });
    renderAt(`/?producto=${CONICA}&comprar=1`, <Route path="/" element={<ShopPage />} />);
    expect(await screen.findByRole("heading", { name: "Compra con una cuenta de cliente" })).toBeTruthy();
  });
});

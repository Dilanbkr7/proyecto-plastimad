import { describe, expect, it } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { CatalogPanel } from "../components/CatalogPanel";
import { mockFetch } from "./helpers";
import type { Product } from "../types/product";

const product = (over: Partial<Product>): Product => ({
  id: "p1",
  name: "Cuadrada alta",
  description: "Una maceta sobria de líneas limpias.",
  category: "Macetas",
  price_cents: 2600,
  unit: "unidad",
  colors: ["Negro carbón"],
  sizes: ["Mediana"],
  model_url: "",
  image_url: "",
  active: true,
  demo: false,
  length_cm: 60,
  width_cm: 60,
  height_cm: 55,
  ...over,
});

describe("panel de productos", () => {
  it("muestra el precio, el tamaño y si el producto está oculto", async () => {
    mockFetch({ body: { products: [product({}), product({ id: "p2", name: "Baja", active: false })] } });
    render(<CatalogPanel admin />);
    const card = (await screen.findByRole("heading", { name: "Cuadrada alta" })).closest("article")!;
    expect(within(card).getByText("$26,00", { exact: false })).toBeTruthy();
    expect(within(card).getByText(/^Mediana · 60 × 60 × 55 cm/)).toBeTruthy();
    expect(screen.getByText("INACTIVO")).toBeTruthy();
  });

  it("avisa al instante si el nombre ya existe (sin importar tildes ni mayúsculas)", async () => {
    mockFetch({ body: { products: [product({ name: "Cónica" })] } });
    render(<CatalogPanel admin />);
    fireEvent.click(await screen.findByRole("button", { name: "+ Nuevo producto" }));
    expect(screen.getByRole("heading", { name: "Nuevo producto" })).toBeTruthy();
    const name = screen.getByLabelText(/^Nombre de la maceta/);
    fireEvent.change(name, { target: { value: "CONICA" } });
    fireEvent.blur(name);
    expect((await screen.findAllByRole("alert"))[0].textContent).toMatch(/Ya existe un producto llamado «Cónica»/);
  });

  it("los cinco pasos del formulario están en orden", async () => {
    mockFetch({ body: { products: [] } });
    render(<CatalogPanel admin />);
    fireEvent.click(await screen.findByRole("button", { name: "+ Nuevo producto" }));
    const legends = [...document.querySelectorAll("legend")].map((l) => l.textContent);
    expect(legends).toEqual([
      "1 Datos básicos",
      "2 Precio",
      "3 Tamaño y medidas",
      "4 Foto y modelo 3D",
      "5 Publicación",
    ]);
    // Sin modelo 3D no se ofrecen colores: el producto queda en Negro carbón.
    expect(screen.queryByText("Colores disponibles")).toBeNull();
    fireEvent.click(screen.getByRole("radio", { name: /Grande/ }));
    expect((screen.getByLabelText("Ancho (cm)") as HTMLInputElement).value).toBe("80");
  });

  it("pide confirmación antes de eliminar", async () => {
    const fetchMock = mockFetch(
      { body: { products: [product({})] } },
      { body: { ok: true } },
      { body: { products: [] } },
    );
    render(<CatalogPanel admin />);
    fireEvent.click(await screen.findByRole("button", { name: "Eliminar producto" }));
    expect(screen.getByRole("alertdialog").textContent).toMatch(/¿Eliminar «Cuadrada alta» para siempre\?/);
    fireEvent.click(screen.getByRole("button", { name: "Sí, eliminar" }));
    await waitFor(() => expect(fetchMock.mock.calls[1][0]).toBe("/api/products/p1"));
    expect(fetchMock.mock.calls[1][1].method).toBe("DELETE");
  });
});

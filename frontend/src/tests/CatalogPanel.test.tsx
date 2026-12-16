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

  it("los cuatro pasos del formulario están en orden", async () => {
    mockFetch({ body: { products: [] } });
    render(<CatalogPanel admin />);
    fireEvent.click(await screen.findByRole("button", { name: "+ Nuevo producto" }));
    const legends = [...document.querySelectorAll("legend")].map((l) => l.textContent);
    expect(legends).toEqual([
      "1 Datos básicos",
      "2 Precio",
      "3 Tamaño y medidas",
      "4 Foto y modelo 3D",
    ]);
    // Sin modelo 3D no se ofrecen colores: el producto queda en Negro carbón.
    expect(screen.queryByText("Colores disponibles")).toBeNull();
    // La categoría es fija: solo Macetas, sin opción de crear otra.
    const category = screen.getByLabelText("Categoría") as HTMLInputElement;
    expect(category.value).toBe("Macetas");
    expect(category.readOnly).toBe(true);
    expect(screen.queryByText("Otra categoría…")).toBeNull();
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

  it("la foto subida se puede eliminar, pero sin foto no se puede guardar", async () => {
    const id = "3cc67eb1-e5b8-4fc8-9d4f-200000000001";
    const withPhoto = product({ id, image_url: `/api/products/${id}/image?v=1` });
    const fetchMock = mockFetch({ body: { products: [withPhoto] } });
    render(<CatalogPanel admin />);
    fireEvent.click(await screen.findByRole("button", { name: "Editar producto ↗" }));
    fireEvent.click(screen.getByRole("button", { name: "Eliminar" }));
    expect(screen.getByText("Sube tu foto en JPG, PNG o WebP.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Guardar cambios" }));
    expect(await screen.findByText("Sube la foto y el modelo 3D (.glb) para publicar la maceta.")).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("no deja publicar una maceta sin foto o sin modelo 3D", async () => {
    const fetchMock = mockFetch({ body: { products: [] } });
    render(<CatalogPanel admin />);
    fireEvent.click(await screen.findByRole("button", { name: "+ Nuevo producto" }));
    fireEvent.change(screen.getByLabelText(/Nombre de la maceta/), { target: { value: "Maceta Fina Alta" } });
    fireEvent.change(screen.getByLabelText(/^Descripción/), { target: { value: "Maceta de madera plástica reciclada." } });
    fireEvent.change(screen.getByLabelText(/Precio final/), { target: { value: "23" } });
    fireEvent.click(screen.getByRole("button", { name: "Publicar" }));
    expect(await screen.findByText("Sube la foto y el modelo 3D (.glb) para publicar la maceta.")).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

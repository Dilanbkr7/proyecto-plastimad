import { describe, expect, it } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import { Route } from "react-router-dom";
import { PanelPage } from "../pages/PanelPage";
import { admin, customer, mockFetch, renderAt } from "./helpers";

const routes = (
  <>
    <Route path="/acceso" element={<p>Acceso</p>} />
    <Route path="/panel" element={<PanelPage area="panel" />} />
    <Route path="/admin" element={<PanelPage area="admin" />} />
  </>
);
const location = () => screen.getByTestId("location").textContent;

describe("paneles por rol", () => {
  it("sin sesión envía a /acceso", async () => {
    mockFetch({ body: { user: null } });
    renderAt("/panel", routes);
    await waitFor(() => expect(location()).toBe("/acceso"));
  });

  it("un cliente no puede abrir /admin", async () => {
    mockFetch({ body: { user: customer } }, { body: { user: customer } }, { body: { requests: [] } });
    renderAt("/admin", routes);
    await waitFor(() => expect(location()).toBe("/panel"));
    expect(await screen.findByRole("heading", { name: "Mis pedidos" })).toBeTruthy();
  });

  it("el administrador abre «Pedidos y mensajes» por defecto", async () => {
    mockFetch({ body: { user: admin } }, { body: { requests: [] } });
    renderAt("/admin", routes);
    expect(await screen.findByRole("heading", { name: "Pedidos y mensajes" })).toBeTruthy();
    expect(await screen.findByText("Bandeja de pedidos")).toBeTruthy();
  });

  it("el administrador abre «Productos»", async () => {
    mockFetch({ body: { user: admin } }, { body: { products: [] } });
    renderAt("/admin?view=catalog", routes);
    expect(await screen.findByRole("heading", { name: "Productos" })).toBeTruthy();
  });

  it("el administrador ve «Clientes y cuentas»", async () => {
    mockFetch(
      { body: { user: admin } },
      { body: { users: [customer, admin] } },
    );
    renderAt("/admin?view=users", routes);
    expect(await screen.findByRole("heading", { name: "Clientes y cuentas" })).toBeTruthy();
    expect(await screen.findByText("ana@correo.com")).toBeTruthy();
    expect(screen.getByText("Administración")).toBeTruthy();
  });

  it("el cliente ve sus datos en «Mi cuenta»", async () => {
    mockFetch({ body: { user: customer } });
    renderAt("/panel?view=profile", routes);
    expect(await screen.findByRole("heading", { name: "Mi cuenta" })).toBeTruthy();
    expect((screen.getByLabelText("Nombre") as HTMLInputElement).value).toBe("Ana Cliente");
    expect(screen.queryByText("Clientes y cuentas")).toBeNull();
  });
});

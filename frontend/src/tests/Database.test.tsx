import { describe, expect, it, vi } from "vitest";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { Route } from "react-router-dom";
import { DatabasePanel } from "../components/DatabasePanel";
import { renderAt } from "./helpers";

const tables = [
  { name: "products", count: 6, browsable: true, columns: [{ column_name: "id", data_type: "char" }, { column_name: "colors", data_type: "longtext" }] },
  { name: "sessions", count: 2, browsable: false, columns: [{ column_name: "token_hash", data_type: "char" }] },
];
function mockApi() {
  const fetchMock = vi.fn(async (url: string) => {
    const table = new URL(url, "http://x").searchParams.get("table");
    return new Response(
      JSON.stringify({
        engine: "MariaDB",
        schema: "plastimad",
        table,
        limit: 50,
        tables,
        rows: table === "products" ? [{ id: "p1", name: "Cónica", colors: ["Tomate"], active: true }] : [],
      }),
    );
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

describe("Base de datos (administrador)", () => {
  it("muestra el motor, las tablas con su cantidad y los registros", async () => {
    mockApi();
    renderAt("/admin", <Route path="/admin" element={<DatabasePanel />} />);
    expect(await screen.findByText("Cónica")).toBeTruthy();
    expect(screen.getByText(/MariaDB · esquema plastimad/)).toBeTruthy();
    expect(screen.getByRole("option", { name: "products · 6 registros" })).toBeTruthy();
    expect(screen.getByText("Estructura de products · 2 columnas")).toBeTruthy();
    expect(screen.getByText(/"Tomate"/)).toBeTruthy();
  });

  it("las tablas privadas solo muestran su estructura", async () => {
    const fetchMock = mockApi();
    renderAt("/admin", <Route path="/admin" element={<DatabasePanel />} />);
    fireEvent.change(await screen.findByLabelText("Tabla"), { target: { value: "sessions" } });
    expect(await screen.findByText(/Las credenciales, sesiones, imágenes privadas/)).toBeTruthy();
    await waitFor(() => expect(fetchMock).toHaveBeenLastCalledWith("/api/database?table=sessions", expect.anything()));
    expect(screen.queryByRole("table")).toBeNull();
  });
});

import { render } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import type { ReactNode } from "react";
import { vi } from "vitest";

/** Muestra la ruta actual para comprobar redirecciones. */
function Location() {
  const location = useLocation();
  return <output data-testid="location">{location.pathname}</output>;
}

export function renderAt(path: string, routes: ReactNode) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>{routes}</Routes>
      <Location />
    </MemoryRouter>,
  );
}

/** Reemplaza fetch por respuestas preparadas, en orden. */
export function mockFetch(...responses: { status?: number; body: unknown }[]) {
  const fetchMock = vi.fn();
  for (const r of responses)
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify(r.body), { status: r.status ?? 200 }),
    );
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

export const customer = {
  id: "c8ecfd22-c558-4dcc-955d-19a9cbcbaa5d",
  name: "Ana Cliente",
  email: "ana@correo.com",
  phone: "",
  company: "",
  role: "customer" as const,
  active: true,
  created_at: "2026-12-12T15:00:00.000Z",
};
export const admin = {
  ...customer,
  id: "a0000000-0000-4000-8000-000000000000",
  name: "Administrador PLASTIMAD",
  email: "dilan@plastimad.com",
  role: "administrator" as const,
};

/** Respuesta de /api/personalization cuando la IA no está activada. */
export const personalizationOff = {
  available: false,
  message: "La personalización con IA está lista para activar.",
  catalog: { candidates: [], colors: [], expectedProducts: 6, complete: false },
};

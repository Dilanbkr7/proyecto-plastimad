import { describe, expect, it, vi } from "vitest";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { Route } from "react-router-dom";
import { FeedbackPanel } from "../components/FeedbackPanel";
import { LandingServices } from "../components/storefront/LandingServices";
import { brochurePlanter } from "../services/catalog";
import type { Feedback } from "../types/feedback";
import { customer, personalizationOff, renderAt } from "./helpers";

const ID = "7d1f1c2e-6a3b-4c5d-8e9f-0a1b2c3d4e5f";
const item = (status: Feedback["status"], response = ""): Feedback => ({
  id: ID,
  user_id: customer.id,
  customer_name: customer.name,
  kind: "complaint",
  subject: "Entrega tarde",
  message: "Llegó un día después.",
  status,
  response,
  created_at: "2026-12-13T15:00:00.000Z",
});

/** Simula la API y guarda lo que se envía. */
function mockApi(feedback: Feedback[], user: unknown = customer) {
  const sent: { url: string; method: string; body: unknown }[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      if (init?.method && init.method !== "GET") {
        sent.push({ url, method: init.method, body: JSON.parse(String(init.body)) });
        return new Response(JSON.stringify({ feedback: feedback[0] ?? {} }));
      }
      return new Response(
        JSON.stringify(
          url.includes("auth/session") ? { user } : url.includes("personalization") ? personalizationOff : { feedback },
        ),
      );
    }),
  );
  return sent;
}
const panel = (admin: boolean) =>
  renderAt("/panel", <Route path="/panel" element={<FeedbackPanel admin={admin} />} />);

describe("Quejas y sugerencias en el panel", () => {
  it("el cliente envía una sugerencia con contador de caracteres", async () => {
    const sent = mockApi([]);
    panel(false);
    expect(await screen.findByText("Tus quejas, sugerencias y respuestas aparecerán aquí.")).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/Asunto/), { target: { value: "Más colores" } });
    expect(screen.getByText("11/20 caracteres")).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/Tu mensaje/), { target: { value: "Un verde oliva." } });
    fireEvent.click(screen.getByRole("button", { name: "Enviar al equipo" }));
    await waitFor(() =>
      expect(sent[0]).toMatchObject({
        url: "/api/feedback",
        method: "POST",
        body: { kind: "suggestion", subject: "Más colores", message: "Un verde oliva." },
      }),
    );
  });

  it("el cliente ve la respuesta de PLASTIMAD", async () => {
    mockApi([item("resolved", "Lo sentimos, ya mejoramos la ruta.")]);
    panel(false);
    expect(await screen.findByText("Respuesta de PLASTIMAD")).toBeTruthy();
    expect(screen.getByText("Resuelta")).toBeTruthy();
    expect(screen.getByText("QUEJA")).toBeTruthy();
  });

  it("el administrador responde y cambia el estado", async () => {
    const sent = mockApi([item("open")]);
    panel(true);
    fireEvent.click(await screen.findByRole("button", { name: "Responder y gestionar ↗" }));
    fireEvent.change(screen.getByLabelText("Respuesta"), { target: { value: "Gracias, lo revisamos." } });
    fireEvent.change(screen.getByLabelText("Estado"), { target: { value: "resolved" } });
    expect([...(screen.getByLabelText("Estado") as HTMLSelectElement).options].map((o) => o.text)).toEqual(["Abierta", "Resuelta"]);
    fireEvent.click(screen.getByRole("button", { name: "Guardar respuesta" }));
    await waitFor(() =>
      expect(sent[0]).toMatchObject({
        url: `/api/feedback/${ID}`,
        method: "PATCH",
        body: { response: "Gracias, lo revisamos.", status: "resolved" },
      }),
    );
    expect(screen.getByText(`QUEJA · ${customer.name}`)).toBeTruthy();
  });

  it("una resuelta ya no se puede gestionar", async () => {
    mockApi([item("resolved", "Listo")]);
    panel(true);
    expect(await screen.findByText("Resuelta")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Responder y gestionar ↗" })).toBeNull();
  });
});

describe("«Te escuchamos» en la portada", () => {
  it("sin sesión indica que se gestiona desde el panel", async () => {
    mockApi([], null);
    renderAt("/", <Route path="/" element={<LandingServices product={brochurePlanter} />} />);
    expect(await screen.findByText(/Las sugerencias de clientes se gestionan desde su panel/)).toBeTruthy();
  });

  it("con sesión envía el mensaje y enlaza a la respuesta", async () => {
    const sent = mockApi([]);
    renderAt("/", <Route path="/" element={<LandingServices product={brochurePlanter} />} />);
    fireEvent.change(await screen.findByLabelText("Tipo de mensaje"), { target: { value: "complaint" } });
    fireEvent.change(screen.getByLabelText("Asunto"), { target: { value: "Entrega tarde" } });
    fireEvent.change(screen.getByLabelText("Tu mensaje"), { target: { value: "Llegó un día después." } });
    fireEvent.click(screen.getByRole("button", { name: "Enviar mensaje" }));
    expect(await screen.findByText("Gracias por compartir tu experiencia.")).toBeTruthy();
    expect(sent[0].body).toEqual({ kind: "complaint", subject: "Entrega tarde", message: "Llegó un día después." });
    expect(screen.getByRole("link", { name: "Consultar respuesta y estado ↗" }).getAttribute("href")).toBe(
      "/panel?view=feedback",
    );
  });
});

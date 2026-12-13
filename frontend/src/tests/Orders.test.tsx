import { beforeAll, describe, expect, it, vi } from "vitest";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { Route } from "react-router-dom";
import { RequestsPanel } from "../components/RequestsPanel";
import type { CommercialRequest, RequestEvent } from "../types/request";
import { admin, customer, renderAt } from "./helpers";

const ID = "9c1f0a2b-0000-4000-8000-000000000000";
const order = (status: CommercialRequest["status"], rating: number | null = null): CommercialRequest => ({
  id: ID,
  user_id: customer.id,
  customer_name: customer.name,
  customer_email: customer.email,
  product_name: null,
  analysis_id: null,
  title: "Pedido de 2 macetas",
  description: "",
  quantity: 3,
  color: "Varios colores",
  size: "",
  finish: "",
  unit_price_cents: 0,
  estimated_total_cents: 9200,
  status,
  created_at: "2026-12-13T15:00:00.000Z",
  updated_at: "2026-12-13T15:00:00.000Z",
  payment_method: "cod",
  rating,
  delivery: {
    full_name: "Ana Pérez",
    phone: "099 123 4567",
    city: "Quito",
    address: "Av. Amazonas N24 y Colón",
    reference: "Frente al parque",
  },
  items: [
    { product_id: "p1", name: "Cónica", color: "Tomate", quantity: 2, unit_price_cents: 3500, subtotal_cents: 7000, image_url: "/images/coleccion/conica.webp" },
    { product_id: "p2", name: "Hexagonal", color: "Celeste", quantity: 1, unit_price_cents: 2200, subtotal_cents: 2200, image_url: "/images/coleccion/hexagonal.webp" },
  ],
});
const events: RequestEvent[] = [
  {
    id: "e1",
    author_id: customer.id,
    author_name: customer.name,
    message: "¡Gracias por tu compra, Ana Pérez!",
    status: "new",
    internal: false,
    system: true,
    created_at: "2026-12-13T15:00:00.000Z",
  },
];

/** Simula /api/requests y /api/requests/:id; guarda los PATCH enviados. */
function mockApi(request: CommercialRequest) {
  const sent: unknown[] = [];
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    if (init?.method === "PATCH") {
      sent.push(JSON.parse(String(init.body)));
      return new Response(JSON.stringify({ ok: true }));
    }
    const body = url.endsWith("/requests") ? { requests: [request] } : { request, events };
    return new Response(JSON.stringify(body));
  });
  vi.stubGlobal("fetch", fetchMock);
  return sent;
}
const show = (user: typeof customer | typeof admin) =>
  renderAt(
    "/panel",
    <Route path="/panel" element={<RequestsPanel admin={user.role === "administrator"} userId={user.id} />} />,
  );

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
});

describe("Mis pedidos (cliente)", () => {
  it("muestra seguimiento, productos, entrega y conversación", async () => {
    mockApi(order("confirmed"));
    show(customer);
    const detail = await screen.findByRole("region", { name: "Pedido y conversación" });
    const steps = within(detail).getByRole("list", { name: "Seguimiento del pedido" });
    expect(within(steps).getByText("Confirmado").getAttribute("aria-current")).toBe("step");
    expect(within(detail).getByText("Cónica")).toBeTruthy();
    expect(within(detail).getByText("2 × $35,00")).toBeTruthy();
    expect(within(detail).getByText("Contraentrega · pagas al recibir")).toBeTruthy();
    expect(within(detail).getByText("PLASTIMAD · mensaje automático")).toBeTruthy();
    expect(screen.getByText("2 productos")).toBeTruthy();
  });

  it("envía un mensaje a PLASTIMAD", async () => {
    const sent = mockApi(order("new"));
    show(customer);
    const box = await screen.findByLabelText("Escribir a PLASTIMAD");
    fireEvent.change(box, { target: { value: "¿Llega el sábado?" } });
    fireEvent.click(screen.getByRole("button", { name: "Enviar mensaje" }));
    await waitFor(() => expect(sent).toEqual([{ message: "¿Llega el sábado?", internal: false }]));
  });

  it("pide confirmación antes de cancelar", async () => {
    const sent = mockApi(order("new"));
    show(customer);
    fireEvent.click(await screen.findByRole("button", { name: "Cancelar mi pedido" }));
    expect(screen.getByText("¿Seguro que quieres cancelar tu pedido?")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Sí, cancelar" }));
    await waitFor(() => expect(sent).toEqual([{ status: "cancelled", message: "", internal: false }]));
  });

  it("al entregarse abre la ventana de 5 estrellas y guarda la calificación", async () => {
    const sent = mockApi(order("delivered"));
    show(customer);
    expect(await screen.findByText("¿Qué te pareció tu maceta?")).toBeTruthy();
    const send = screen.getByRole("button", { name: "ENVIAR" }) as HTMLButtonElement;
    expect(send.disabled).toBe(true);
    fireEvent.click(screen.getByRole("radio", { name: "4 estrellas" }));
    fireEvent.click(send);
    await waitFor(() => expect(sent).toEqual([{ rating: 4 }]));
  });

  it("muestra la calificación ya guardada y no vuelve a preguntar", async () => {
    mockApi(order("delivered", 5));
    show(customer);
    expect((await screen.findAllByLabelText("Calificación: 5 de 5 estrellas")).length).toBe(2);
    expect(document.querySelector("dialog")?.open).toBe(false);
  });
});

describe("Bandeja de pedidos (administrador)", () => {
  it("filtra y avanza el pedido con «Confirmar pedido»", async () => {
    const sent = mockApi(order("new"));
    show(admin);
    expect(await screen.findByText("Bandeja de pedidos")).toBeTruthy();
    expect(screen.getByRole("button", { name: /Por atender/ })).toBeTruthy();
    fireEvent.click(await screen.findByRole("button", { name: "Confirmar pedido" }));
    await waitFor(() => expect(sent).toEqual([{ status: "confirmed", message: "", internal: false }]));
  });

  it("un pedido entregado queda cerrado: sin reabrir ni escribir", async () => {
    mockApi(order("delivered"));
    show(admin);
    expect(await screen.findByText(/fue entregado y quedó cerrado/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Reabrir/ })).toBeNull();
    expect(screen.queryByRole("textbox", { name: "Mensaje al cliente" })).toBeNull();
    expect(document.querySelector("dialog")).toBeNull();
  });
});

import { describe, expect, it } from "vitest";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { Route } from "react-router-dom";
import { AuthPage } from "../pages/AuthPage";
import { admin, customer, mockFetch, renderAt } from "./helpers";

// La primera llamada de /acceso y /registro pregunta si ya hay sesión.
const noSession = { body: { user: null } };

const routes = (
  <>
    <Route path="/acceso" element={<AuthPage mode="login" />} />
    <Route path="/registro" element={<AuthPage mode="register" />} />
    <Route path="/panel" element={<p>Panel cliente</p>} />
    <Route path="/admin" element={<p>Panel administrador</p>} />
  </>
);

function fill(label: string | RegExp, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

describe("formulario de acceso", () => {
  it("registra un cliente y abre su panel", async () => {
    const fetchMock = mockFetch(noSession, { body: { user: customer } });
    renderAt("/registro", routes);
    expect(screen.getByRole("heading", { name: "Tu próximo comienzo." })).toBeTruthy();
    fill("Nombre completo", "Ana Cliente");
    fill("Correo electrónico", "ana@correo.com");
    fill(/^Contraseña/, "clavesegura123");
    fireEvent.click(screen.getByRole("button", { name: /Crear mi cuenta/ }));
    await waitFor(() => expect(screen.getByTestId("location").textContent).toBe("/panel"));
    const [url, init] = fetchMock.mock.calls[1];
    expect(url).toBe("/api/auth/register");
    expect(JSON.parse(init.body)).toEqual({
      name: "Ana Cliente",
      email: "ana@correo.com",
      password: "clavesegura123",
    });
  });

  it("envía al administrador a /admin al iniciar sesión", async () => {
    mockFetch(noSession, { body: { user: admin } });
    renderAt("/acceso", routes);
    fill("Correo electrónico", admin.email);
    fill(/^Contraseña/, "clave");
    fireEvent.click(screen.getByRole("button", { name: /Iniciar sesión/ }));
    await waitFor(() => expect(screen.getByTestId("location").textContent).toBe("/admin"));
  });

  it("muestra el error del servidor y no cambia de página", async () => {
    mockFetch(noSession, { status: 401, body: { error: "Correo o contraseña incorrectos." } });
    renderAt("/acceso", routes);
    fill("Correo electrónico", "ana@correo.com");
    fill(/^Contraseña/, "mala");
    fireEvent.click(screen.getByRole("button", { name: /Iniciar sesión/ }));
    expect((await screen.findByRole("alert")).textContent).toBe("Correo o contraseña incorrectos.");
    expect(screen.getByTestId("location").textContent).toBe("/acceso");
  });

  it("con sesión iniciada, /acceso lleva directo al panel", async () => {
    mockFetch({ body: { user: customer } });
    renderAt("/acceso", routes);
    await waitFor(() => expect(screen.getByTestId("location").textContent).toBe("/panel"));
  });

  it("el ojo muestra y oculta la contraseña", () => {
    mockFetch(noSession);
    renderAt("/acceso", routes);
    const input = screen.getByLabelText(/^Contraseña/) as HTMLInputElement;
    expect(input.type).toBe("password");
    fireEvent.click(screen.getByRole("button", { name: "Mostrar contraseña" }));
    expect(input.type).toBe("text");
    fireEvent.click(screen.getByRole("button", { name: "Ocultar contraseña" }));
    expect(input.type).toBe("password");
  });

  it("exige 12 caracteres en la contraseña al registrarse", () => {
    renderAt("/registro", routes);
    expect(screen.getByLabelText(/^Contraseña/).getAttribute("minLength")).toBe("12");
    expect(screen.getByText("Usa al menos 12 caracteres.")).toBeTruthy();
  });
});

describe("recuperar contraseña", () => {
  const recovery = (
    <>
      <Route path="/acceso" element={<AuthPage mode="login" />} />
      <Route path="/recuperar" element={<AuthPage mode="forgot" />} />
      <Route path="/restablecer" element={<AuthPage mode="reset" />} />
    </>
  );

  it("enlaza «Olvidé mi contraseña» y envía las instrucciones", async () => {
    const message =
      "Te enviamos un enlace a tu correo para crear una nueva contraseña.";
    const fetchMock = mockFetch(noSession, { body: { message } });
    renderAt("/acceso", recovery);
    fireEvent.click(screen.getByRole("link", { name: "Olvidé mi contraseña" }));
    expect(screen.getByRole("heading", { name: "Recupera tu acceso." })).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Correo electrónico"), {
      target: { value: "ana@correo.com" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Restablecer contraseña/ }));
    expect(await screen.findByText(message)).toBeTruthy();
    expect(fetchMock.mock.calls[1][0]).toBe("/api/auth/forgot");
  });

  it("envía el token del enlace junto con la nueva contraseña", async () => {
    const token = "b".repeat(64);
    const fetchMock = mockFetch({ body: { message: "Contraseña actualizada. Inicia sesión de nuevo." } });
    renderAt(`/restablecer?token=${token}`, recovery);
    fireEvent.change(screen.getByLabelText(/^Nueva contraseña/), {
      target: { value: "nuevaclave1234" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Guardar contraseña/ }));
    await screen.findByText("Contraseña actualizada. Inicia sesión de nuevo.");
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({
      password: "nuevaclave1234",
      token,
    });
  });
});

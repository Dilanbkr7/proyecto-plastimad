import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { BrandMark, Icon } from "./Icons";
import { PasswordInput } from "./PasswordInput";
import { ThemeToggle } from "./ThemeToggle";
import { api, errorMessage } from "../services/api";
import { safeDestination } from "../services/navigation";
import type { User } from "../types/user";

export type AuthMode = "login" | "register" | "forgot" | "reset";

/** Formulario único de acceso: iniciar sesión, registrarse y recuperar la contraseña. */
export function AuthForm({
  mode,
  token = "",
  next = "",
  expired = false,
}: {
  mode: AuthMode;
  token?: string;
  next?: string;
  expired?: boolean;
}) {
  const navigate = useNavigate();
  const [error, setError] = useState(
    expired ? "Tu sesión terminó. Inicia sesión de nuevo para continuar." : "",
  );
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);
  const titles = {
    login: "Vuelve a tu espacio.",
    register: "Tu próximo comienzo.",
    forgot: "Recupera tu acceso.",
    reset: "Una nueva contraseña.",
  };
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");
    setPending(true);
    const body: Record<string, FormDataEntryValue> = Object.fromEntries(
      new FormData(event.currentTarget),
    );
    if (mode === "reset") body.token = token;
    try {
      const result = await api<{ user?: User; message?: string }>(`auth/${mode}`, "POST", body);
      if (result.user) {
        navigate(
          safeDestination(next, result.user.role === "administrator" ? "/admin" : "/panel"),
          { replace: true },
        );
      } else setMessage(result.message || "Operación completada.");
    } catch (error) {
      setError(errorMessage(error));
    } finally {
      setPending(false);
    }
  }
  return (
    <main className="p-auth">
      <aside className="p-auth-story">
        <Link to="/" className="brand">
          <BrandMark />
          <span>
            PLASTIMAD<small>DISEÑO CONSCIENTE</small>
          </span>
        </Link>
        <div>
          <span className="eyebrow">UNA NUEVA VIDA, POR NATURALEZA</span>
          <h1>
            Grandes ideas.
            <br />
            <em>Espacios vivos.</em>
          </h1>
          <p>
            Explora materiales, imagina posibilidades y da seguimiento a cada paso de tu
            proyecto.
          </p>
        </div>
        <Link to="/">← Volver a la experiencia</Link>
      </aside>
      <section className="p-auth-main">
        <ThemeToggle className="p-theme-corner" />
        <div className="p-auth-card">
          {(mode === "login" || mode === "register") && (
          <nav className="p-auth-tabs" aria-label="Acceso">
            <Link
              to={`/acceso?next=${encodeURIComponent(next)}`}
              aria-current={mode === "login" ? "page" : undefined}
            >
              Ya tengo cuenta
            </Link>
            <Link
              to={`/registro?next=${encodeURIComponent(next)}`}
              aria-current={mode === "register" ? "page" : undefined}
            >
              Crear cuenta
            </Link>
          </nav>
          )}
          <span className="p-kicker">TU CUENTA PLASTIMAD</span>
          <h2>{titles[mode]}</h2>
          <p>
            {mode === "register"
              ? "Crea tu cuenta para comprar, seguir tus pedidos y conversar con PLASTIMAD."
              : mode === "login"
                ? "Accede a tus pedidos y conversaciones."
                : "Te ayudamos a recuperar el acceso a tu cuenta."}
          </p>
          <form onSubmit={submit} className="p-form">
            {mode === "register" && (
              <label>
                Nombre completo
                <input name="name" autoComplete="name" required minLength={2} maxLength={100} />
              </label>
            )}
            {mode !== "reset" && (
              <label>
                Correo electrónico
                <input name="email" type="email" autoComplete="email" required maxLength={200} />
              </label>
            )}
            {mode !== "forgot" && (
            <label>
              {mode === "reset" ? "Nueva contraseña" : "Contraseña"}
              <PasswordInput
                name="password"
                autoComplete={mode === "login" ? "current-password" : "new-password"}
                minLength={mode === "login" ? 1 : 8}
                maxLength={128}
                required
              />
              {mode !== "login" && <small>Usa al menos 8 caracteres.</small>}
            </label>
            )}
            {mode === "login" && (
              <Link className="p-form-link" to="/recuperar">
                Olvidé mi contraseña
              </Link>
            )}
            {error && (
              <p className="p-error" role="alert">
                {error}
              </p>
            )}
            {message && (
              <p className="p-success" role="status">
                {message}
              </p>
            )}
            <button className="p-button" disabled={pending}>
              {pending
                ? "Un momento…"
                : mode === "login"
                  ? "Iniciar sesión"
                  : mode === "register"
                    ? "Crear mi cuenta"
                    : mode === "forgot"
                      ? "Restablecer contraseña"
                      : "Guardar contraseña"}
              <Icon />
            </button>
          </form>
          {(mode === "forgot" || mode === "reset") && (
            <p className="p-auth-switch">
              <Link to={`/acceso?next=${encodeURIComponent(next)}`}>Volver a iniciar sesión</Link>
            </p>
          )}
          <p className="p-auth-switch">
            <Link to="/">Seguir navegando sin iniciar sesión</Link>
          </p>
          <div className="p-auth-note">
            <Icon name="leaf" />
            <span>Un solo acceso. Tu espacio según tu rol.</span>
          </div>
        </div>
      </section>
    </main>
  );
}

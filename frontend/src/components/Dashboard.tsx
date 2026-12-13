import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import { BrandMark } from "./Icons";
import { ThemeToggle } from "./ThemeToggle";
import { CatalogPanel } from "./CatalogPanel";
import { DatabasePanel } from "./DatabasePanel";
import { FeedbackPanel } from "./FeedbackPanel";
import { ProfilePanel, UsersPanel } from "./PeoplePanel";
import { RequestsPanel } from "./RequestsPanel";
import { Notice } from "./Shared";
import { api, errorMessage } from "../services/api";
import type { User } from "../types/user";
import s from "./Dashboard.module.css";

// Vistas del panel según el rol.
const views: Record<string, [string, string]> = {
  requests: ["Pedidos y mensajes", "Selecciona un pedido para ver sus productos y conversar."],
  catalog: ["Productos", "Administra las macetas, sus colores y precios."],
  users: ["Clientes y cuentas", "Consulta los registros, últimos accesos y permisos."],
  database: ["Base de datos", "Consulta las tablas y registros del sistema."],
  profile: ["Mi cuenta", "Actualiza tus datos y contraseña."],
  feedback: ["Quejas y sugerencias", "Consulta los mensajes y sus respuestas."],
};

// Trazos de 24 px, mismo estilo que Icons.
const tabIcons: Record<string, ReactNode> = {
  requests: (
    <>
      <path d="M4 6h16v12H4z" />
      <path d="m4 7 8 6 8-6" />
    </>
  ),
  catalog: (
    <>
      <path d="M5 10h14l-1.6 9H6.6z" />
      <path d="M12 10c0-3.5 2-5.5 5.5-5.5 0 3.5-2 5.5-5.5 5.5ZM12 10c0-2.6-1.5-4-4-4 0 2.6 1.5 4 4 4Z" />
    </>
  ),
  users: (
    <>
      <circle cx="9" cy="8" r="3" />
      <path d="M3.5 19c.5-3 2.8-5 5.5-5s5 2 5.5 5M16 5.2a3 3 0 0 1 0 5.6M17.5 14c1.8.6 2.8 2.3 3 5" />
    </>
  ),
  database: (
    <>
      <ellipse cx="12" cy="6" rx="7" ry="2.8" />
      <path d="M5 6v12c0 1.5 3.1 2.8 7 2.8s7-1.3 7-2.8V6M5 12c0 1.5 3.1 2.8 7 2.8s7-1.3 7-2.8" />
    </>
  ),
  feedback: (
    <>
      <path d="M4 5h16v11H10l-4.5 3.5V16H4z" />
      <path d="M8 9.5h8M8 12.5h5" />
    </>
  ),
};
function TabIcon({ id }: { id: string }) {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {tabIcons[id]}
    </svg>
  );
}

/** Marco del panel: cabecera, pestañas según el rol y la vista activa. */
export function Dashboard({
  initialUser,
  initialView,
  initialRequest,
}: {
  initialUser: User;
  initialView?: string | null;
  initialRequest?: string | null;
}) {
  const navigateTo = useNavigate();
  const [user, setUser] = useState(initialUser);
  const admin = user.role === "administrator";
  const allowed = admin
    ? ["requests", "catalog", "users", "database", "profile", "feedback"]
    : ["requests", "profile", "feedback"];
  const tabList = admin ? ["requests", "catalog", "users", "database", "feedback"] : ["requests", "feedback"];
  // Los enlaces sin vista abren la bandeja de pedidos.
  const [view, setView] = useState(
    initialView && allowed.includes(initialView) ? initialView : "requests",
  );
  const [notice, setNotice] = useState("");
  const [request, setRequest] = useState(initialRequest || "");
  const tabs = useRef<HTMLElement>(null);
  // En pantallas angostas la barra se desplaza: mantiene visible la pestaña activa.
  useEffect(() => {
    tabs.current
      ?.querySelector<HTMLElement>('[aria-current="page"]')
      ?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  }, [view]);
  function navigate(next: string, requestId = "") {
    setView(next);
    setNotice("");
    setRequest(requestId);
    window.history.replaceState(
      null,
      "",
      `${admin ? "/admin" : "/panel"}?view=${next}${requestId ? `&pedido=${encodeURIComponent(requestId)}` : ""}`,
    );
  }
  async function logout() {
    try {
      await api("auth/logout", "POST", {});
      navigateTo("/acceso", { replace: true });
    } catch (e) {
      setNotice(errorMessage(e));
    }
  }
  return (
    <div className={`p-shell ${s.shell}`}>
      <header className={s.header}>
        <Link className={s.brand} to="/" aria-label="PLASTIMAD, ir a la tienda">
          <BrandMark /> <span>PLASTIMAD</span>
        </Link>
        <span className={s.identity}>
          {user.name} <small>{admin ? "Administración" : "Cliente"}</small>
        </span>
        <nav className={s.account} aria-label="Cuenta y tienda">
          <Link className={s.store} to="/#coleccion">
            Ver tienda ↗
          </Link>
          <button type="button" onClick={() => navigate("profile")}>
            Mi cuenta
          </button>
          <button type="button" onClick={logout}>
            Salir
          </button>
        </nav>
        <ThemeToggle />
      </header>
      <main className={s.main}>
        <div className={s.navigation}>
          <nav
            ref={tabs}
            className={s.tabs}
            aria-label={admin ? "Administración de la tienda" : "Mi panel"}
          >
            {tabList.map((id) => (
              <button
                type="button"
                key={id}
                className={view === id ? s.active : undefined}
                aria-current={view === id ? "page" : undefined}
                onClick={() => navigate(id)}
              >
                <TabIcon id={id} />
                {!admin && id === "requests" ? "Mis pedidos" : views[id][0]}
              </button>
            ))}
          </nav>
        </div>
        <div className={s.heading}>
          <div>
            <h1>{view === "requests" && !admin ? "Mis pedidos" : views[view][0]}</h1>
            <p>
              {view === "requests" && !admin
                ? "Abre un pedido para ver tus productos o escribir a PLASTIMAD."
                : views[view][1]}
            </p>
          </div>
        </div>
        {notice && <Notice error>{notice}</Notice>}
        {view === "requests" && (
          <RequestsPanel key={request || "orders"} admin={admin} userId={user.id} initialRequest={request} />
        )}
        {view === "catalog" && admin && <CatalogPanel admin />}
        {view === "users" && admin && <UsersPanel />}
        {view === "database" && admin && <DatabasePanel />}
        {view === "profile" && <ProfilePanel user={user} onUpdate={setUser} />}
        {view === "feedback" && <FeedbackPanel admin={admin} />}
      </main>
    </div>
  );
}

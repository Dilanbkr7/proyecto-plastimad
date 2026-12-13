import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import { BrandMark } from "./Icons";
import { ThemeToggle } from "./ThemeToggle";
import { CatalogPanel } from "./CatalogPanel";
import { ProfilePanel, UsersPanel } from "./PeoplePanel";
import { Notice } from "./Shared";
import { api, errorMessage } from "../services/api";
import type { User } from "../types/user";
import s from "./Dashboard.module.css";

// Vistas disponibles. Los demás módulos (pedidos, quejas y sugerencias,
// base de datos) agregan aquí sus pestañas.
const views: Record<string, [string, string]> = {
  catalog: ["Productos", "Administra las macetas, sus colores y precios."],
  users: ["Clientes y cuentas", "Consulta los registros, últimos accesos y permisos."],
  profile: ["Mi cuenta", "Actualiza tus datos y contraseña."],
};

// Trazos de 24 px, mismo estilo que Icons.
const tabIcons: Record<string, ReactNode> = {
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
}: {
  initialUser: User;
  initialView?: string | null;
}) {
  const navigateTo = useNavigate();
  const [user, setUser] = useState(initialUser);
  const admin = user.role === "administrator";
  const allowed = admin ? ["catalog", "users", "profile"] : ["profile"];
  const tabList = admin ? ["catalog", "users"] : [];
  const fallback = allowed[0];
  const [view, setView] = useState(
    initialView && allowed.includes(initialView) ? initialView : fallback,
  );
  const [notice, setNotice] = useState("");
  const tabs = useRef<HTMLElement>(null);
  // En pantallas angostas la barra se desplaza: mantiene visible la pestaña activa.
  useEffect(() => {
    tabs.current
      ?.querySelector<HTMLElement>('[aria-current="page"]')
      ?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  }, [view]);
  function navigate(next: string) {
    setView(next);
    setNotice("");
    window.history.replaceState(null, "", `${admin ? "/admin" : "/panel"}?view=${next}`);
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
                {views[id][0]}
              </button>
            ))}
          </nav>
        </div>
        <div className={s.heading}>
          <div>
            <h1>{views[view][0]}</h1>
            <p>{views[view][1]}</p>
          </div>
        </div>
        {notice && <Notice error>{notice}</Notice>}
        {view === "catalog" && admin && <CatalogPanel admin />}
        {view === "users" && admin && <UsersPanel />}
        {view === "profile" && <ProfilePanel user={user} onUpdate={setUser} />}
      </main>
    </div>
  );
}

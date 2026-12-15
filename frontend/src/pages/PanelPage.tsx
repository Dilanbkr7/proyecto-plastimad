import { useEffect, useState } from "react";
import { Navigate, useSearchParams } from "react-router-dom";
import { Dashboard } from "../components/Dashboard";
import { Loading } from "../components/Shared";
import { api, SESSION_ENDED } from "../services/api";
import type { User } from "../types/user";

/**
 * /panel (cliente) y /admin (administrador).
 * Sin sesión envía a /acceso; con el rol equivocado, al panel que corresponde.
 */
export function PanelPage({ area }: { area: "panel" | "admin" }) {
  const [params] = useSearchParams();
  const [user, setUser] = useState<User | null | undefined>(undefined);
  useEffect(() => {
    document.title = area === "admin" ? "Administración | PLASTIMAD" : "Mi espacio | PLASTIMAD";
    let active = true;
    api<{ user: User | null }>("auth/session")
      .then((result) => active && setUser(result.user))
      .catch(() => active && setUser(null));
    return () => {
      active = false;
    };
  }, [area]);
  // Si la sesión se cierra (en otra pestaña, por vencimiento o porque se desactivó la cuenta),
  // el panel se cierra y pide iniciar sesión de nuevo.
  const [ended, setEnded] = useState(false);
  useEffect(() => {
    if (!user) return;
    const end = () => setEnded(true);
    const check = () => {
      if (document.hidden) return;
      api<{ user: User | null }>("auth/session")
        .then((result) => {
          if (!result.user || !result.user.active) end();
        })
        .catch(() => undefined);
    };
    window.addEventListener(SESSION_ENDED, end);
    window.addEventListener("focus", check);
    document.addEventListener("visibilitychange", check);
    const timer = setInterval(check, 20000);
    return () => {
      window.removeEventListener(SESSION_ENDED, end);
      window.removeEventListener("focus", check);
      document.removeEventListener("visibilitychange", check);
      clearInterval(timer);
    };
  }, [user]);
  if (ended) return <Navigate to="/acceso?sesion=finalizada" replace />;
  if (user === undefined)
    return (
      <div className="p-shell">
        <Loading />
      </div>
    );
  if (!user) return <Navigate to="/acceso" replace />;
  if (area === "panel" && user.role === "administrator") return <Navigate to="/admin" replace />;
  if (area === "admin" && user.role !== "administrator") return <Navigate to="/panel" replace />;
  return <Dashboard initialUser={user} initialView={params.get("view")} initialRequest={params.get("pedido")} />;
}

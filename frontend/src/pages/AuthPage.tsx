import { useEffect } from "react";
import { Navigate, useSearchParams } from "react-router-dom";
import { AuthForm, type AuthMode } from "../components/AuthForm";
import { accountPath, useSession } from "../services/session";

/** /acceso, /registro, /recuperar y /restablecer. ?next= indica a dónde volver. */
export function AuthPage({ mode }: { mode: AuthMode }) {
  const [params] = useSearchParams();
  // Si ya inició sesión, «Iniciar sesión» o «Mi cuenta» lo llevan directo a su panel.
  const user = useSession(mode === "login" || mode === "register");
  useEffect(() => {
    document.title = "PLASTIMAD — Una nueva vida, por naturaleza";
  }, []);
  if (user && (mode === "login" || mode === "register")) {
    const next = params.get("next") ?? "";
    return <Navigate to={next.startsWith("/") && !next.startsWith("//") ? next : accountPath(user)} replace />;
  }
  return (
    <AuthForm
      key={mode}
      mode={mode}
      token={params.get("token") ?? ""}
      next={params.get("next") ?? ""}
      expired={params.get("sesion") === "finalizada"}
    />
  );
}

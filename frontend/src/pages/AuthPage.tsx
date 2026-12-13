import { useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import { AuthForm, type AuthMode } from "../components/AuthForm";

/** /acceso, /registro, /recuperar y /restablecer. ?next= indica a dónde volver. */
export function AuthPage({ mode }: { mode: AuthMode }) {
  const [params] = useSearchParams();
  useEffect(() => {
    document.title = "PLASTIMAD — Una nueva vida, por naturaleza";
  }, []);
  return (
    <AuthForm
      key={mode}
      mode={mode}
      token={params.get("token") ?? ""}
      next={params.get("next") ?? ""}
    />
  );
}

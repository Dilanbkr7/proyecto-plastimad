import { useResource } from "./api";
import type { User } from "../types/user";

/** Sesión actual: undefined mientras carga, null si no ha iniciado sesión. */
export function useSession(enabled = true) {
  const session = useResource<{ user: User | null }>(enabled ? "auth/session" : null);
  if (!enabled) return null;
  if (session.loading && !session.data) return undefined;
  return session.data?.user ?? null;
}

/** Cada rol tiene su propio panel. */
export const accountPath = (user: User) => (user.role === "administrator" ? "/admin" : "/panel");

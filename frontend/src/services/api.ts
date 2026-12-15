import { useCallback, useEffect, useRef, useState } from "react";

export const OFFLINE_MESSAGE =
  "No pudimos conectar con PLASTIMAD. Revisa tu conexión a internet e inténtalo de nuevo en unos segundos.";
/** Evento que avisa a la página que la sesión terminó (cerrada, vencida o cuenta desactivada). */
export const SESSION_ENDED = "plastimad:session-ended";
export const WAKING_MESSAGE =
  "El servidor se está iniciando. Espera unos segundos e inténtalo de nuevo.";

/**
 * fetch con mensajes claros en español: si no hay conexión o el servidor no
 * responde con JSON (por ejemplo, mientras arranca), lanza un error entendible.
 */
export async function request<T = Record<string, unknown>>(
  path: string,
  init?: RequestInit,
): Promise<{ response: Response; data: T }> {
  let response: Response;
  try {
    response = await fetch(path, { credentials: "same-origin", ...init });
  } catch (error) {
    if (error instanceof DOMException && (error.name === "AbortError" || error.name === "TimeoutError"))
      throw error;
    throw new Error(OFFLINE_MESSAGE);
  }
  // 401 fuera del inicio de sesión = la sesión ya no existe: la página lleva a /acceso.
  if (response.status === 401 && !path.startsWith("/api/auth/")) window.dispatchEvent(new Event(SESSION_ENDED));
  let data: T;
  try {
    data = (await response.json()) as T;
  } catch {
    throw new Error(response.ok ? "Recibimos una respuesta incompleta. Inténtalo de nuevo." : WAKING_MESSAGE);
  }
  return { response, data };
}

/** Llama a la API de Express (/api/...) y devuelve el JSON o lanza el error. */
export async function api<T>(url: string, method = "GET", body?: unknown): Promise<T> {
  const { response, data } = await request<T & { error?: string }>(`/api/${url}`, {
    method,
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!response.ok) throw new Error(data.error || "No se pudo completar la operación.");
  return data;
}

const wait = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve) => {
    const timer = setTimeout(resolve, ms);
    signal.addEventListener("abort", () => clearTimeout(timer), { once: true });
  });

/**
 * Carga un recurso y permite volver a pedirlo con refresh(). Si se corta la
 * conexión lo reintenta solo; y si ya había datos (actualización automática),
 * los mantiene en pantalla sin mostrar el error.
 */
export function useResource<T>(url: string | null) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [revision, setRevision] = useState(0);
  const loaded = useRef(false);
  const refresh = useCallback(() => setRevision((x) => x + 1), []);
  useEffect(() => {
    loaded.current = false;
  }, [url]);
  useEffect(() => {
    if (!url) return;
    const controller = new AbortController();
    const load = async (attempt: number): Promise<T> => {
      try {
        const { response, data: value } = await request<T & { error?: string }>(`/api/${url}`, {
          signal: controller.signal,
        });
        if (!response.ok) throw Object.assign(new Error(value.error || "No se pudo cargar la información."), { status: response.status });
        return value;
      } catch (error) {
        const status = (error as { status?: number }).status;
        const retry = !controller.signal.aborted && attempt < 3 && (status === undefined || status === 502 || status === 503 || status === 504);
        if (!retry) throw error;
        await wait(2000 * (attempt + 1), controller.signal);
        return load(attempt + 1);
      }
    };
    load(0)
      .then((value) => {
        loaded.current = true;
        setData(value);
        setError("");
      })
      .catch((error: Error) => {
        if (controller.signal.aborted || error.name === "AbortError") return;
        if (!loaded.current) setError(error.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [url, revision]);
  return { data, error, loading, refresh };
}

export function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : "No se pudo completar la operación.";
}

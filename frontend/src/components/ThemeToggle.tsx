import { useSyncExternalStore } from "react";
import s from "./ThemeToggle.module.css";

const storageKey = "plastimad-theme";
const changed = "plastimad-theme-change";
type Theme = "light" | "dark";

const read = (): Theme =>
  document.documentElement.dataset.theme === "dark" ? "dark" : "light";
function subscribe(notify: () => void) {
  window.addEventListener(changed, notify);
  return () => window.removeEventListener(changed, notify);
}

/** Cambia entre el tema claro y el oscuro de todo el sistema con un clic. */
export function ThemeToggle({ className = "" }: { className?: string }) {
  const theme = useSyncExternalStore<Theme>(subscribe, read, () => "light");
  const dark = theme === "dark";
  function toggle() {
    const next: Theme = dark ? "light" : "dark";
    const root = document.documentElement;
    // Una transición corta solo durante el cambio, para no afectar animaciones.
    root.classList.add("theme-switching");
    window.setTimeout(() => root.classList.remove("theme-switching"), 450);
    if (next === "dark") root.dataset.theme = "dark";
    else delete root.dataset.theme;
    try {
      localStorage.setItem(storageKey, next);
    } catch {
      // Sin almacenamiento: el cambio sigue valiendo mientras la página esté abierta.
    }
    window.dispatchEvent(new Event(changed));
  }
  return (
    <button
      type="button"
      className={`${s.toggle} ${className}`}
      onClick={toggle}
      aria-pressed={dark}
      aria-label={dark ? "Cambiar al tema claro" : "Cambiar al tema oscuro"}
      title={dark ? "Tema claro" : "Tema oscuro"}
    >
      <svg
        viewBox="0 0 24 24"
        width="18"
        height="18"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        {dark ? (
          <>
            <circle cx="12" cy="12" r="4" />
            <path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M18.7 5.3l-1.6 1.6M6.9 17.1l-1.6 1.6" />
          </>
        ) : (
          <path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5Z" />
        )}
      </svg>
    </button>
  );
}

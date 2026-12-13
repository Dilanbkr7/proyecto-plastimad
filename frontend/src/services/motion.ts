/**
 * Utilidades de animación con requestAnimationFrame (API del navegador).
 * Reemplazan lo que el proyecto original hacía con GSAP, sin agregar librerías.
 */
export type Ease = (t: number) => number;

const clamp01 = (t: number) => Math.max(0, Math.min(1, t));

export const ease = {
  none: (t: number) => t,
  power1Out: (t: number) => 1 - (1 - t) * (1 - t),
  power2Out: (t: number) => 1 - (1 - t) ** 3,
  power2InOut: (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2),
};

/** Curva cúbica de Bézier como las de CSS (x1, y1, x2, y2). */
export function cubicBezier(x1: number, y1: number, x2: number, y2: number): Ease {
  const curve = (a: number, b: number, t: number) =>
    3 * a * (1 - t) ** 2 * t + 3 * b * (1 - t) * t ** 2 + t ** 3;
  const slope = (a: number, b: number, t: number) =>
    3 * a * (1 - t) ** 2 + 6 * (b - a) * (1 - t) * t + 3 * (1 - b) * t ** 2;
  return (x: number) => {
    if (x <= 0 || x >= 1) return clamp01(x);
    let t = x;
    for (let i = 0; i < 8; i++) {
      const d = slope(x1, x2, t);
      if (Math.abs(d) < 1e-6) break;
      t = clamp01(t - (curve(x1, x2, t) - x) / d);
    }
    // Bisección por si Newton no convergió.
    let lo = 0,
      hi = 1;
    for (let i = 0; i < 20 && Math.abs(curve(x1, x2, t) - x) > 1e-5; i++) {
      if (curve(x1, x2, t) < x) lo = t;
      else hi = t;
      t = (lo + hi) / 2;
    }
    return curve(y1, y2, t);
  };
}

/** Llama a callback en cada cuadro con el tiempo transcurrido (ms). Devuelve cómo detenerlo. */
export function onEveryFrame(callback: (deltaMs: number) => void) {
  let frame = 0;
  let last = performance.now();
  const loop = (now: number) => {
    callback(now - last);
    last = now;
    frame = requestAnimationFrame(loop);
  };
  frame = requestAnimationFrame(loop);
  return () => cancelAnimationFrame(frame);
}

export type Tween = { kill: () => void; isActive: () => boolean };

/** Anima un número de from a to en duration segundos. */
export function tween(
  from: number,
  to: number,
  duration: number,
  curve: Ease,
  onUpdate: (value: number) => void,
  onComplete?: () => void,
): Tween {
  let active = true;
  let frame = 0;
  const start = performance.now();
  const step = (now: number) => {
    if (!active) return;
    const t = duration <= 0 ? 1 : clamp01((now - start) / (duration * 1000));
    onUpdate(from + (to - from) * curve(t));
    if (t < 1) frame = requestAnimationFrame(step);
    else {
      active = false;
      onComplete?.();
    }
  };
  if (duration <= 0) step(start);
  else frame = requestAnimationFrame(step);
  return {
    kill: () => {
      active = false;
      cancelAnimationFrame(frame);
    },
    isActive: () => active,
  };
}

/** Lleva la ventana a una posición vertical, animada o al instante. */
export function scrollWindowTo(top: number, duration: number, curve: Ease = ease.power2Out) {
  return tween(window.scrollY, top, duration, curve, (y) =>
    window.scrollTo({ top: y, behavior: "instant" }),
  );
}

/** Avance (0 a 1) de un elemento entre dos puntos del scroll. */
export function scrollProgress(start: number, end: number, current = window.scrollY) {
  return end > start ? clamp01((current - start) / (end - start)) : 0;
}

/** Estilos que antes ponía gsap.set: opacidad con visibilidad, desplazamiento y escala. */
export function setStyle(
  el: HTMLElement | null | undefined,
  v: { autoAlpha?: number; opacity?: number; y?: number; scale?: number; scaleX?: number; yPercent?: number; xPercent?: number; filter?: string },
) {
  if (!el) return;
  if (v.autoAlpha !== undefined) {
    el.style.opacity = String(v.autoAlpha);
    el.style.visibility = v.autoAlpha === 0 ? "hidden" : "inherit";
  }
  if (v.opacity !== undefined) el.style.opacity = String(v.opacity);
  if (v.filter !== undefined) el.style.filter = v.filter;
  const parts: string[] = [];
  if (v.xPercent !== undefined || v.yPercent !== undefined)
    parts.push(`translate(${v.xPercent ?? 0}%, ${v.yPercent ?? 0}%)`);
  if (v.y !== undefined) parts.push(`translate3d(0, ${v.y}px, 0)`);
  if (v.scale !== undefined) parts.push(`scale(${v.scale})`);
  if (v.scaleX !== undefined) parts.push(`scaleX(${v.scaleX})`);
  if (parts.length) el.style.transform = parts.join(" ");
}

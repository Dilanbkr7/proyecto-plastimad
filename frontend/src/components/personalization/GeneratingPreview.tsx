import { useEffect, useState } from "react";
import { FillImage } from "../FillImage";
import s from "./PlanterPersonalization.module.css";

const stages = [
  "Analizando tu espacio",
  "Eligiendo la maceta ideal",
  "Integrando la maceta en tu foto",
  "Ajustando luz, sombras y color",
] as const;
// Progress (0-100) at which each stage starts.
const starts = [0, 20, 46, 74];
const sparkles = [
  { left: "18%", top: "24%", delay: "0s" },
  { left: "72%", top: "18%", delay: "0.7s" },
  { left: "58%", top: "62%", delay: "1.3s" },
  { left: "26%", top: "70%", delay: "1.9s" },
  { left: "84%", top: "48%", delay: "2.4s" },
];

/**
 * Shown while the proposal is being created. It does not know how long the
 * free Hugging Face queue will take, so progress eases towards 94 % and only
 * the real answer ends it. The photo starts blurred and sharpens as it moves.
 */
export function GeneratingPreview({ photo }: { photo: string | null }) {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const started = performance.now();
    const timer = window.setInterval(
      () => setSeconds((performance.now() - started) / 1000),
      250,
    );
    return () => window.clearInterval(timer);
  }, []);
  const progress = 94 * (1 - Math.exp(-seconds / 24));
  const active = starts.reduce(
    (index, start, i) => (progress >= start ? i : index),
    0,
  );
  return (
    <div className={s.generating} role="status" aria-live="polite">
      <div className={s.generatingFrame}>
        {photo && (
          <FillImage
            src={photo}
            alt=""
            sizes="(max-width:760px) 90vw, 42vw"
            style={{
              filter: `blur(${(14 - progress * 0.115).toFixed(1)}px) saturate(${(0.7 + progress / 300).toFixed(2)})`,
            }}
          />
        )}
        <span className={s.scan} aria-hidden="true" />
        {sparkles.map((sparkle) => (
          <i
            key={sparkle.left}
            className={s.sparkle}
            style={{
              left: sparkle.left,
              top: sparkle.top,
              animationDelay: sparkle.delay,
            }}
            aria-hidden="true"
          >
            ✦
          </i>
        ))}
        <span className={s.generatingBadge}>
          <span className={s.dots} aria-hidden="true">
            <b />
            <b />
            <b />
          </span>
          Generando tu imagen
        </span>
      </div>
      <div
        className={s.progress}
        role="progressbar"
        aria-label="Progreso de la generación"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(progress)}
      >
        <span style={{ width: `${progress}%` }} />
      </div>
      <ol className={s.stages}>
        {stages.map((label, index) => (
          <li
            key={label}
            className={
              index < active ? s.done : index === active ? s.current : undefined
            }
            aria-current={index === active ? "step" : undefined}
          >
            <span aria-hidden="true">{index < active ? "✓" : index + 1}</span>
            {label}
            {index === active && "…"}
          </li>
        ))}
      </ol>
      {seconds > 40 && (
        <p className={s.slow}>
          La cola gratuita de Hugging Face puede tardar unos minutos. Puedes
          dejar esta página abierta.
        </p>
      )}
    </div>
  );
}

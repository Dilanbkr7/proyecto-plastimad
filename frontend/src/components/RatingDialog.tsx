import { useEffect, useRef, useState } from "react";
import s from "./RatingDialog.module.css";

/**
 * Ventana que se abre al cliente cuando su pedido llega a Entregado.
 * Cinco estrellas: se elige una sola y el botón ENVIAR guarda la calificación.
 */
export function RatingDialog({
  open,
  pending,
  error,
  onSubmit,
  onClose,
}: {
  open: boolean;
  pending: boolean;
  error: string;
  onSubmit: (rating: number) => void;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [rating, setRating] = useState(0);
  const [hover, setHover] = useState(0);
  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (open && !element.open) element.showModal();
    if (!open && element.open) element.close();
  }, [open]);
  const shown = hover || rating;
  return (
    <dialog
      ref={dialog}
      className={s.dialog}
      aria-labelledby="rating-title"
      onClose={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <button
        type="button"
        className={s.close}
        aria-label="Cerrar"
        onClick={onClose}
      >
        ×
      </button>
      <span className={s.kicker}>TU PEDIDO FUE ENTREGADO</span>
      <h2 id="rating-title">¿Qué te pareció tu maceta?</h2>
      <p>Toca una estrella para calificar tu compra.</p>
      <div
        className={s.stars}
        role="radiogroup"
        aria-label="Calificación de 1 a 5 estrellas"
        onMouseLeave={() => setHover(0)}
      >
        {[1, 2, 3, 4, 5].map((value) => (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={rating === value}
            aria-label={`${value} ${value === 1 ? "estrella" : "estrellas"}`}
            className={value <= shown ? s.on : undefined}
            onMouseEnter={() => setHover(value)}
            onClick={() => setRating(value)}
          >
            ★
          </button>
        ))}
      </div>
      {error && (
        <p role="alert" className={s.error}>
          {error}
        </p>
      )}
      <button
        type="button"
        className={s.send}
        disabled={!rating || pending}
        onClick={() => onSubmit(rating)}
      >
        {pending ? "ENVIANDO…" : "ENVIAR"}
      </button>
    </dialog>
  );
}

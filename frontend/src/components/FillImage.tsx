import type { CSSProperties, ImgHTMLAttributes } from "react";

const fill: CSSProperties = {
  position: "absolute",
  inset: 0,
  width: "100%",
  height: "100%",
  color: "transparent",
};

/** Imagen que ocupa todo su contenedor (el contenedor debe tener position relativa o absoluta). */
export function FillImage({
  style,
  preload = false,
  alt,
  ...props
}: ImgHTMLAttributes<HTMLImageElement> & { alt: string; preload?: boolean }) {
  return (
    <img
      {...props}
      alt={alt}
      decoding="async"
      loading={preload ? "eager" : "lazy"}
      fetchPriority={preload ? "high" : undefined}
      style={{ ...fill, ...style }}
    />
  );
}

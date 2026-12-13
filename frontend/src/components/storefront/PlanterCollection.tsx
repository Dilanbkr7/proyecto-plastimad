import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useResource } from "../../services/api";
import { money, planterCollection } from "../../services/catalog";
import type { Product } from "../../types/product";
import { FillImage } from "../FillImage";
import { Icon } from "../Icons";
import { PlanterProductDetail } from "./PlanterProductDetail";
import s from "./PlanterCollection.module.css";

const countWords: Record<number, string> = {
  2: "DOS",
  3: "TRES",
  4: "CUATRO",
  5: "CINCO",
  6: "SEIS",
  7: "SIETE",
  8: "OCHO",
  9: "NUEVE",
  10: "DIEZ",
  11: "ONCE",
  12: "DOCE",
};

/** Las 6 macetas base en su orden y después las creadas desde el panel (con foto). */
export function collectionProducts(all: Product[]) {
  const base = planterCollection.flatMap((item) => {
    const product = all.find((p) => p.id === item.id && p.active);
    return product ? [product] : [];
  });
  const added = all
    .filter((p) => p.active && !p.demo && p.image_url && !planterCollection.some((item) => item.id === p.id))
    .reverse();
  return [...base, ...added];
}

export function PlanterCollection() {
  const catalog = useResource<{ products: Product[] }>("products");
  const [selected, setSelected] = useState<Product | null>(null);
  const [returnDismissed, setReturnDismissed] = useState(false);
  const [params] = useSearchParams();
  const products = collectionProducts(catalog.data?.products || []);
  const count = countWords[products.length];
  // Desde el catálogo (?vista=producto|3d) o al volver de iniciar sesión (?comprar=1) se abre la ficha.
  const returning =
    !returnDismissed && (params.get("comprar") === "1" || ["3d", "producto"].includes(params.get("vista") || ""))
      ? products.find((p) => p.id === params.get("producto")) || null
      : null;
  const displayed = selected || returning;
  return (
    <section id="coleccion" className={s.section} aria-label="Colección de macetas">
      <header>
        <div>
          <span className={s.kicker}>{count ? `${count} FORMAS` : "FORMAS"} DE HABITAR LO VERDE</span>
          <h2>
            Una forma para <em>cada espacio.</em>
          </h2>
          <p>
            Curvas suaves, líneas precisas y volúmenes con carácter. Descubre la maceta que acompaña tu manera de
            vivir.
          </p>
        </div>
        <Link to="/catalogo">
          Ver catálogo completo <Icon />
        </Link>
      </header>
      {catalog.loading && <p role="status">Cargando la colección…</p>}
      {catalog.error && (
        <p role="alert">
          No pudimos cargar la colección. <button onClick={catalog.refresh}>Volver a intentar</button>
        </p>
      )}
      {!catalog.loading && !catalog.error && !products.length && (
        <p>La colección estará disponible cuando se publique en el catálogo.</p>
      )}
      <div className={s.grid}>
        {products.map((product, index) => (
          <article className={s.card} key={product.id}>
            <button
              type="button"
              className={s.photo}
              onClick={() => setSelected(product)}
              aria-label={`Ver maceta ${product.name} y sus colores`}
            >
              <FillImage
                src={product.image_url}
                alt={`Maceta ${product.name}, fotografía original en Negro carbón`}
              />
              <span className={s.number}>{String(index + 1).padStart(2, "0")} / PLASTIMAD</span>
            </button>
            <div className={s.body}>
              <div className={s.title}>
                <h3>
                  <button type="button" onClick={() => setSelected(product)}>
                    {product.name}
                  </button>
                </h3>
                <strong>{product.price_cents ? money(product.price_cents) : "Consultar"}</strong>
              </div>
              <span className={s.color}>{product.colors.join(" · ")}</span>
              <p>{product.description}</p>
              <button className={s.buy} onClick={() => setSelected(product)}>
                Ver maceta y colores <Icon />
              </button>
            </div>
          </article>
        ))}
      </div>
      <p className={s.note}>
        Precio por unidad. Explora negro, tomate y celeste en la ficha. Las fotografías originales muestran el
        acabado negro; medidas, existencias y entrega se confirman con el equipo.
      </p>
      <PlanterProductDetail
        key={`${displayed?.id || "closed"}-${Boolean(!selected && returning)}`}
        product={displayed}
        initialBuy={Boolean(!selected && returning && params.get("comprar") === "1")}
        initialView={!selected && returning && params.get("vista") === "3d" ? "3d" : "photo"}
        initialColor={!selected && returning ? params.get("color") || "Negro carbón" : undefined}
        initialQuantity={
          !selected && returning
            ? Math.min(99, Math.max(1, Math.floor(Number(params.get("cantidad"))) || 1))
            : 1
        }
        onClose={() => {
          setSelected(null);
          setReturnDismissed(true);
        }}
      />
    </section>
  );
}

import { useState } from "react";
import { api, errorMessage, useResource } from "../services/api";
import { ProductForm } from "./ProductForm";
import { Link } from "react-router-dom";
import { dimensions, money, planterCollection, planterColors, productSize } from "../services/catalog";
import type { Product } from "../types/product";
import { Empty, Loading, Notice } from "./Shared";
import { Icon } from "./Icons";
const blank: Product = {
  id: "",
  name: "",
  description: "",
  category: "Macetas",
  price_cents: 0,
  unit: "unidad",
  colors: planterColors.map((c) => c.name),
  sizes: ["Mediana"],
  model_url: "",
  image_url: "",
  active: true,
  demo: false,
};
export function CatalogPanel({ admin = false }: { admin?: boolean }) {
  const { data, error, loading, refresh } = useResource<{
    products: Product[];
  }>(admin ? "products?all=true" : "products");
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [edit, setEdit] = useState<Product | null>(null);
  const [confirming, setConfirming] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const [toggling, setToggling] = useState("");
  /** Activa o desactiva la publicación de la maceta en la tienda. */
  async function togglePublished(product: Product) {
    setToggling(product.id);
    setDeleteError("");
    try {
      await api(`products/${product.id}`, "PATCH", { ...product, active: !product.active });
      refresh();
    } catch (error) {
      setDeleteError(errorMessage(error));
    } finally {
      setToggling("");
    }
  }
  async function remove(product: Product) {
    setDeleting(true);
    setDeleteError("");
    try {
      await api(`products/${product.id}`, "DELETE");
      setConfirming("");
      refresh();
    } catch (error) {
      setDeleteError(errorMessage(error));
    } finally {
      setDeleting(false);
    }
  }
  const products =
    data?.products.filter(
      (p) =>
        (!category || p.category === category) &&
        `${p.name} ${p.description}`
          .toLowerCase()
          .includes(search.toLowerCase()),
    ) || [];
  return (
    <>
      <div className="p-toolbar">
        <input
          aria-label="Buscar productos"
          placeholder="Buscar en la colección…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select
          aria-label="Categoría"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
        >
          <option value="">Todas las categorías</option>
          {[...new Set(data?.products.map((p) => p.category))].map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        {admin && (
          <button
            className="p-button"
            onClick={() => {
              setEdit({ ...blank });
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
          >
            + Nuevo producto
          </button>
        )}
      </div>
      {error && <Notice error>{error}</Notice>}
      {deleteError && <Notice error>{deleteError}</Notice>}
      {loading && <Loading />}
      {edit && (
        <ProductForm
          key={edit.id || "new"}
          product={edit}
          categories={[...new Set(data?.products.map((p) => p.category))]}
          existing={data?.products ?? []}
          onClose={() => setEdit(null)}
          onSaved={() => {
            setEdit(null);
            refresh();
          }}
        />
      )}
      <div className="p-product-grid">
        {products.map((p) => (
          <article className="p-product" key={p.id}>
            <div className="p-product-image">
              {p.image_url && (
                <img
                  src={p.image_url}
                  alt={`Maceta ${p.name}`}
                  loading="lazy"
                  style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "contain" }}
                />
              )}
              {!p.image_url && (
                <>
                  <Icon name="leaf" width="60" height="60" />
                  <span>{p.category}</span>
                </>
              )}
              <span className="p-product-badge">
                {!p.active ? "INACTIVO" : p.demo ? "SOLO EXHIBICIÓN" : "PLASTIMAD"}
              </span>
            </div>
            <div className="p-product-body">
              <span className="p-kicker">{p.category}</span>
              <h3>{p.name}</h3>
              <p>{p.description}</p>
              <p>
                {productSize(p) ? `${productSize(p)} · ` : ""}
                {dimensions(p)}
              </p>
              <div className="p-product-meta">
                <strong>
                  {p.price_cents ? money(p.price_cents) : "Consultar precio"}
                </strong>
                <span>/{p.unit}</span>
              </div>
              {p.demo && <small>No se muestra en la tienda.</small>}
              <div className="p-product-actions">
                {admin ? (
                  <button
                    className="p-link"
                    onClick={() => {
                      setEdit(p);
                      window.scrollTo({ top: 0, behavior: "smooth" });
                    }}
                  >
                    Editar producto ↗
                  </button>
                ) : null}
                {admin ? (
                  <button
                    type="button"
                    className="p-link"
                    disabled={toggling === p.id}
                    onClick={() => void togglePublished(p)}
                  >
                    {toggling === p.id
                      ? "Guardando…"
                      : p.active
                        ? "Ocultar de la tienda"
                        : "Publicar en la tienda"}
                  </button>
                ) : planterCollection.some((item) => item.id === p.id) || p.image_url ? (
                  <Link className="p-link" to={`/?producto=${p.id}&vista=producto#coleccion`}>
                    Ver maceta y comprar ↗
                  </Link>
                ) : null}
                {p.model_url && (
                  <Link className="p-link" to={`/?producto=${p.id}&vista=3d#coleccion`}>
                    Ver en 3D
                  </Link>
                )}
                {admin &&
                  (confirming === p.id ? (
                    <div
                      className="p-delete-confirm"
                      role="alertdialog"
                      aria-label={`Eliminar ${p.name}`}
                    >
                      <span>
                        ¿Eliminar «{p.name}» para siempre? Se borran su foto y
                        su modelo 3D; los pedidos anteriores conservan sus
                        datos.
                      </span>
                      <div>
                        <button
                          type="button"
                          className="p-danger"
                          disabled={deleting}
                          onClick={() => remove(p)}
                        >
                          {deleting ? "Eliminando…" : "Sí, eliminar"}
                        </button>
                        <button
                          type="button"
                          className="p-link"
                          disabled={deleting}
                          onClick={() => setConfirming("")}
                        >
                          No
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      className="p-delete"
                      onClick={() => {
                        setDeleteError("");
                        setConfirming(p.id);
                      }}
                    >
                      Eliminar producto
                    </button>
                  ))}
              </div>
            </div>
          </article>
        ))}
      </div>
      {!loading && !error && !products.length && (
        <Empty>
          No hay productos que coincidan.{" "}
          {admin
            ? "Crea el primer producto para iniciar tu catálogo."
            : "La colección se publicará aquí cuando esté disponible."}
        </Empty>
      )}
    </>
  );
}

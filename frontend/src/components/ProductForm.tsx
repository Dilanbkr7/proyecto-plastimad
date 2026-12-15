import { lazy, Suspense, useEffect, useMemo, useState, type FormEvent } from "react";
import { api, errorMessage, request } from "../services/api";
import { Notice } from "./Shared";
import {
  classifySize,
  planterColors,
  productModelUrl,
  productSize,
  sizePresets,
} from "../services/catalog";
import {
  CATEGORY_MAX,
  DESCRIPTION_MAX,
  DESCRIPTION_MIN,
  MEASURE_MAX_CM,
  NAME_MAX,
  NAME_MIN,
  NEW_DESCRIPTION_MAX,
  NEW_DESCRIPTION_MIN,
  NEW_NAME_MAX,
  NEW_NAME_MIN,
  categoryProblem,
  descriptionProblem,
  duplicateOf,
  nameProblem,
  tidy,
} from "../services/product-rules";
import type { OptimizedModel } from "../services/optimize-model";
import type { Product } from "../types/product";
import s from "./ProductForm.module.css";

// El visor 3D se carga solo cuando hace falta, para no hacer pesada la página.
const PlanterModelViewer = lazy(() => import("./PlanterModelViewer"));


const mb = (bytes: number) =>
  `${(bytes / 1_000_000).toLocaleString("es-EC", { maximumFractionDigits: 1 })} MB`;

/** Las fotos grandes del celular se reducen en el navegador antes de subirlas. */
async function shrinkPhoto(file: File) {
  if (!file.type.startsWith("image/"))
    throw new Error("Elige una foto JPG, PNG o WebP.");
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 2000 / Math.max(bitmap.width, bitmap.height));
  if (scale === 1 && file.size < 4_000_000) {
    bitmap.close();
    return file;
  }
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const context = canvas.getContext("2d")!;
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/jpeg", 0.9),
  );
  if (!blob) throw new Error("No se pudo preparar la foto.");
  return blob;
}

async function upload(id: string, kind: "model" | "image", file: Blob) {
  const { response, data } = await request<{ error?: string }>(`/api/products/${id}/${kind}`, {
    method: "PUT",
    headers: { "Content-Type": file.type || "application/octet-stream" },
    body: file,
  });
  if (!response.ok)
    throw new Error(
      data.error ||
        (kind === "model"
          ? "No se pudo subir el modelo 3D."
          : "No se pudo subir la foto."),
    );
}

export function ProductForm({
  product,
  categories,
  existing,
  onClose,
  onSaved,
}: {
  product: Product;
  categories: string[];
  existing: { id: string; name: string }[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const isNew = !product.id;
  const nameMin = isNew ? NEW_NAME_MIN : NAME_MIN;
  const nameMax = isNew ? NEW_NAME_MAX : NAME_MAX;
  const descriptionMin = isNew ? NEW_DESCRIPTION_MIN : DESCRIPTION_MIN;
  const descriptionMax = isNew ? NEW_DESCRIPTION_MAX : DESCRIPTION_MAX;
  const [nameText, setNameText] = useState(product.name);
  const [descriptionText, setDescriptionText] = useState(product.description);
  const [touched, setTouched] = useState(false);
  const nameError = touched
    ? (duplicateOf(nameText, existing, product.id)
        ? `Ya existe un producto llamado «${duplicateOf(nameText, existing, product.id)?.name}». Usa otro nombre o edita ese.`
        : null) || nameProblem(nameText, isNew)
    : null;
  const descriptionError = touched ? descriptionProblem(descriptionText, isNew) : null;
  const categoryOptions = useMemo(
    () => [...new Set(["Macetas", ...categories])],
    [categories],
  );
  const [category, setCategory] = useState(
    product.category && categoryOptions.includes(product.category)
      ? product.category
      : product.category
        ? "__other"
        : "Macetas",
  );
  const [colors, setColors] = useState<string[]>(
    isNew
      ? ["Negro carbón"]
      : product.colors.filter((c) => planterColors.some((p) => p.name === c)),
  );
  const [size, setSize] = useState<string>(
    isNew ? "Mediana" : productSize(product) || "",
  );
  const preset = sizePresets.find((p) => p.name === (isNew ? "Mediana" : ""));
  const [measures, setMeasures] = useState({
    length_cm: product.length_cm ?? preset?.length_cm ?? null,
    width_cm: product.width_cm ?? preset?.width_cm ?? null,
    height_cm: product.height_cm ?? preset?.height_cm ?? null,
  });
  const [photo, setPhoto] = useState<{ file: Blob; url: string } | null>(null);
  const [model, setModel] = useState<
    (OptimizedModel & { url: string; name: string }) | null
  >(null);
  const [modelStep, setModelStep] = useState("");
  // Foto o modelo guardados que el administrador quitó con «Eliminar».
  const [removed, setRemoved] = useState({ image: false, model: false });
  const [modelError, setModelError] = useState("");
  const [saving, setSaving] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(
    () => () => {
      if (photo) URL.revokeObjectURL(photo.url);
    },
    [photo],
  );
  useEffect(
    () => () => {
      if (model) URL.revokeObjectURL(model.url);
    },
    [model],
  );

  const savedModel = removed.model ? "" : productModelUrl(product);
  const savedPhoto = removed.image ? "" : product.image_url;
  const currentModel = model?.url || savedModel;
  const currentPhoto = photo?.url || savedPhoto;
  // Se puede eliminar un archivo recién elegido o uno subido desde el panel (no los de las 6 macetas base).
  const uploaded = (url: string) => url.startsWith("/api/products/");
  const canRemovePhoto = Boolean(photo) || uploaded(savedPhoto);
  const canRemoveModel = Boolean(model) || uploaded(savedModel);
  function removePhoto() {
    setPhoto(null);
    if (uploaded(product.image_url)) setRemoved((r) => ({ ...r, image: true }));
  }
  function removeModel() {
    setModel(null);
    setModelError("");
    if (uploaded(product.model_url)) setRemoved((r) => ({ ...r, model: true }));
  }
  const shownColor = colors.includes("Negro carbón")
    ? "Negro carbón"
    : colors[0] || "Negro carbón";
  const suggested = classifySize(measures.length_cm, measures.width_cm);

  function chooseSize(name: string) {
    setSize(name);
    const next = sizePresets.find((p) => p.name === name);
    if (next)
      setMeasures({
        length_cm: next.length_cm,
        width_cm: next.width_cm,
        height_cm: next.height_cm,
      });
  }
  function changeMeasure(key: keyof typeof measures, value: string) {
    const next = { ...measures, [key]: value ? Number(value) : null };
    setMeasures(next);
    const kind = classifySize(next.length_cm, next.width_cm);
    if (kind) setSize(kind);
  }
  async function choosePhoto(file?: File) {
    if (!file) return;
    setNotice("");
    try {
      const blob = await shrinkPhoto(file);
      setPhoto({ file: blob, url: URL.createObjectURL(blob) });
    } catch (error) {
      setNotice(errorMessage(error));
    }
  }
  async function chooseModel(file?: File) {
    if (!file) return;
    setModelError("");
    setModel(null);
    setModelStep("Cargando el modelo…");
    try {
      const { optimizeModel } = await import("../services/optimize-model");
      const result = await optimizeModel(file);
      setModel({
        ...result,
        name: file.name,
        url: URL.createObjectURL(result.file),
      });
      setColors((list) =>
        list.length <= 1 ? planterColors.map((c) => c.name) : list,
      );
    } catch (error) {
      setModelError(errorMessage(error));
    } finally {
      setModelStep("");
    }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice("");
    setTouched(true);
    const form0 = new FormData(event.currentTarget);
    const problem =
      nameProblem(String(form0.get("name")), isNew) ||
      (duplicateOf(String(form0.get("name")), existing, product.id)
        ? "Ese nombre ya existe en el catálogo."
        : null) ||
      descriptionProblem(String(form0.get("description")), isNew) ||
      (category === "__other"
        ? categoryProblem(String(form0.get("category_other")))
        : null);
    if (problem) {
      setNotice(problem);
      document
        .getElementById(
          nameProblem(String(form0.get("name")), isNew) ||
            duplicateOf(String(form0.get("name")), existing, product.id)
            ? "product-name"
            : "product-description",
        )
        ?.focus();
      return;
    }
    if (!colors.length) {
      setNotice("Elige al menos un color disponible.");
      return;
    }
    if (!currentPhoto || !currentModel) {
      setNotice(
        !currentPhoto && !currentModel
          ? "Sube la foto y el modelo 3D (.glb) para publicar la maceta."
          : !currentPhoto
            ? "Falta la foto de la maceta. Súbela para poder publicarla."
            : "Falta el modelo 3D (.glb). Súbelo para poder publicar la maceta.",
      );
      return;
    }
    if (modelStep) {
      setNotice("Espera a que termine de comprimirse el modelo 3D.");
      return;
    }
    const form = new FormData(event.currentTarget);
    const input = {
      ...product,
      name: tidy(String(form.get("name"))),
      description: tidy(String(form.get("description"))),
      category: tidy(
        String(category === "__other" ? form.get("category_other") : category),
      ),
      price_cents: Math.round(Number(form.get("price")) * 100),
      unit: "unidad",
      colors: planterColors
        .map((c) => c.name)
        .filter((name) => colors.includes(name)),
      sizes: [size || "Medidas por confirmar"],
      image_url: removed.image ? "" : product.image_url,
      model_url: removed.model ? "" : product.model_url,
      active: isNew ? true : product.active,
      featured: product.featured,
      ...measures,
    };
    setSaving("Guardando el producto…");
    try {
      const { product: saved } = await api<{ product: Product }>(
        `products${product.id ? `/${product.id}` : ""}`,
        product.id ? "PATCH" : "POST",
        input,
      );
      if (removed.image && !photo) await api(`products/${saved.id}/image`, "DELETE");
      if (removed.model && !model) await api(`products/${saved.id}/model`, "DELETE");
      if (photo) {
        setSaving("Subiendo la foto…");
        await upload(saved.id, "image", photo.file);
      }
      if (model) {
        setSaving("Subiendo el modelo 3D…");
        await upload(saved.id, "model", model.file);
      }
      onSaved();
    } catch (error) {
      setNotice(errorMessage(error));
    } finally {
      setSaving("");
    }
  }

  return (
    <section
      className={`p-card ${s.panel}`}
      aria-labelledby="product-form-title"
    >
      <div className={s.heading}>
        <div>
          <span className="p-kicker">
            {isNew ? "Catálogo · nuevo" : "Catálogo · edición"}
          </span>
          <h2 id="product-form-title">
            {isNew ? "Nuevo producto" : `Editar ${product.name}`}
          </h2>
        </div>
        <button type="button" className="p-link" onClick={onClose}>
          Cerrar ✕
        </button>
      </div>
      <form className={`p-form ${s.form}`} onSubmit={save}>
        <fieldset className={s.section}>
          <legend>
            <b>1</b> Datos básicos
          </legend>
          <div className={s.grid}>
            <label className={s.wide}>
              Nombre de la maceta
              <input
                id="product-name"
                name="name"
                value={nameText}
                onChange={(e) => setNameText(e.target.value)}
                onBlur={() => setTouched(true)}
                required
                minLength={nameMin}
                maxLength={nameMax}
                autoComplete="off"
                aria-invalid={Boolean(nameError)}
                aria-describedby="product-name-help"
                placeholder="Ej.: Cuadrada alta"
              />
              <small
                id="product-name-help"
                className={nameError ? s.fieldError : s.count}
                role={nameError ? "alert" : undefined}
              >
                {nameError ||
                  `${tidy(nameText).length}/${nameMax} · De ${nameMin} a ${nameMax} caracteres. Cada maceta debe tener un nombre distinto.`}
              </small>
            </label>
            <label className={s.wide}>
              Descripción
              <textarea
                id="product-description"
                name="description"
                value={descriptionText}
                onChange={(e) => setDescriptionText(e.target.value)}
                onBlur={() => setTouched(true)}
                required
                minLength={descriptionMin}
                maxLength={descriptionMax}
                aria-invalid={Boolean(descriptionError)}
                placeholder="Cuenta su forma, su acabado y dónde luce mejor."
              />
              <small
                className={descriptionError ? s.fieldError : s.count}
                role={descriptionError ? "alert" : undefined}
              >
                {descriptionError ||
                  `${tidy(descriptionText).length}/${descriptionMax} · De ${descriptionMin} a ${descriptionMax} caracteres.`}
              </small>
            </label>
            <label>
              Categoría
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              >
                {categoryOptions.map((c) => (
                  <option key={c}>{c}</option>
                ))}
                <option value="__other">Otra categoría…</option>
              </select>
            </label>
            {category === "__other" && (
              <label>
                Nombre de la nueva categoría
                <input
                  name="category_other"
                  defaultValue={
                    categoryOptions.includes(product.category)
                      ? ""
                      : product.category
                  }
                  required
                  minLength={2}
                  maxLength={CATEGORY_MAX}
                />
              </label>
            )}
          </div>
        </fieldset>

        <fieldset className={s.section}>
          <legend>
            <b>2</b> Precio
          </legend>
          <div className={s.grid}>
            <label>
              Precio final por unidad (USD)
              <span className={s.money}>
                <i>$</i>
                <input
                  name="price"
                  type="number"
                  inputMode="decimal"
                  min="0.01"
                  step="0.01"
                  max="200"
                  defaultValue={product.price_cents / 100 || ""}
                  placeholder="0,00"
                  required
                />
              </span>
              <small>Incluye IVA y transporte. Máximo $200 por unidad.</small>
            </label>
          </div>
        </fieldset>

        <fieldset className={s.section}>
          <legend>
            <b>3</b> Tamaño y medidas
          </legend>
          <div className={s.sizes} role="radiogroup" aria-label="Tamaño">
            {sizePresets.map((p) => (
              <button
                type="button"
                role="radio"
                aria-checked={size === p.name}
                key={p.name}
                className={size === p.name ? s.on : undefined}
                onClick={() => chooseSize(p.name)}
              >
                <strong>{p.name}</strong>
                <span>
                  {p.length_cm} × {p.width_cm} × {p.height_cm} cm
                </span>
                <small>
                  {p.range} · como {p.like}
                </small>
              </button>
            ))}
          </div>
          <div className={s.measures}>
            {(
              [
                ["height_cm", "Alto"],
                ["width_cm", "Ancho"],
                ["length_cm", "Profundidad"],
              ] as const
            ).map(([key, label]) => (
              <label key={key}>
                {label} (cm)
                <input
                  type="number"
                  inputMode="decimal"
                  min="1"
                  max={MEASURE_MAX_CM}
                  step="0.1"
                  value={measures[key] ?? ""}
                  onChange={(e) => changeMeasure(key, e.target.value)}
                />
              </label>
            ))}
          </div>
          <p className={s.help}>
            Al elegir un tamaño se llenan medidas sugeridas; puedes ajustarlas a
            la medida real.
            {suggested && size !== suggested
              ? ` Con estas medidas la maceta es ${suggested.toLowerCase()}.`
              : ""}
          </p>
        </fieldset>

        <fieldset className={s.section}>
          <legend>
            <b>4</b> Foto y modelo 3D
          </legend>
          <p className={s.help}>
            Sube la foto y el modelo 3D en color <strong>Negro carbón</strong>.
          </p>
          <div className={s.media}>
            <div className={s.mediaBox}>
              <div className={s.mediaHead}>
                <strong>Foto del producto</strong>
                <span className={s.mediaActions}>
                  <label className={s.file}>
                    {currentPhoto ? "Cambiar foto" : "Elegir foto"}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={(e) => {
                        void choosePhoto(e.target.files?.[0]);
                        e.target.value = "";
                      }}
                    />
                  </label>
                  {canRemovePhoto && (
                    <button type="button" className={s.removeFile} onClick={removePhoto}>
                      Eliminar
                    </button>
                  )}
                </span>
              </div>
              <div className={s.stage}>
                {currentPhoto ? (
                  <img
                    src={currentPhoto}
                    alt={`Foto de ${product.name || "la maceta"}`}
                    style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "contain" }}
                  />
                ) : (
                  <div className={s.mediaEmpty}>
                    Sube tu foto en JPG, PNG o WebP.
                  </div>
                )}
              </div>
            </div>
            <div className={s.mediaBox}>
              <div className={s.mediaHead}>
                <strong>Modelo 3D (.glb)</strong>
                <span className={s.mediaActions}>
                  <label className={s.file}>
                    {currentModel ? "Cambiar modelo" : "Elegir modelo"}
                    <input
                      type="file"
                      accept=".glb,model/gltf-binary"
                      disabled={Boolean(modelStep)}
                      onChange={(e) => {
                        void chooseModel(e.target.files?.[0]);
                        e.target.value = "";
                      }}
                    />
                  </label>
                  {canRemoveModel && !modelStep && (
                    <button type="button" className={s.removeFile} onClick={removeModel}>
                      Eliminar
                    </button>
                  )}
                </span>
              </div>
              <div className={s.stage}>
                {modelStep ? (
                  <div className={s.mediaEmpty} role="status">
                    <span className={s.spinner} aria-hidden="true" />
                    {modelStep}
                  </div>
                ) : currentModel ? (
                  <Suspense
                    fallback={
                      <div className={s.mediaEmpty} role="status">
                        Preparando el visor 3D…
                      </div>
                    }
                  >
                    <PlanterModelViewer
                      key={currentModel}
                      url={currentModel}
                      name={product.name || "Nuevo producto"}
                      color={shownColor}
                      plain
                    />
                  </Suspense>
                ) : (
                  <div className={s.mediaEmpty}>
                    Sube tu modelo en .glb.
                  </div>
                )}
              </div>
              {model && <small className={s.ok}>{mb(model.optimizedBytes)}</small>}
              {modelError && (
                <small className={s.error} role="alert">
                  {modelError}
                </small>
              )}
            </div>
          </div>
          <div className={s.colorsBlock}>
              <h4>Marca los colores disponibles para este producto.</h4>
              <div className={s.swatches} role="group" aria-label="Colores">
                {planterColors.map((c) => {
                  const on = colors.includes(c.name);
                  return (
                    <button
                      type="button"
                      key={c.id}
                      aria-pressed={on}
                      className={on ? s.on : undefined}
                      onClick={() =>
                        setColors((list) =>
                          on
                            ? list.filter((x) => x !== c.name)
                            : [...list, c.name],
                        )
                      }
                    >
                      <span style={{ background: c.hex }} />
                      {c.name}
                      {on && <b aria-hidden="true">✓</b>}
                    </button>
                  );
                })}
              </div>
            </div>
        </fieldset>

        {notice && <Notice error>{notice}</Notice>}
        <div className={s.footer}>
          <button
            type="button"
            className="p-button p-secondary"
            onClick={onClose}
            disabled={Boolean(saving)}
          >
            Cancelar
          </button>
          <button
            className="p-button"
            disabled={Boolean(saving) || Boolean(modelStep)}
          >
            {saving || (isNew ? "Publicar" : "Guardar cambios")}
          </button>
        </div>
      </form>
    </section>
  );
}

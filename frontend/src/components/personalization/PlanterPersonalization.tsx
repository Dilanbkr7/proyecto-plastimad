import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from "react";
import { errorMessage, useResource } from "../../services/api";
import { money } from "../../services/catalog";
import {
  generatePersonalization,
  type PersonalizationCapabilities,
  type PersonalizationResponse,
} from "../../services/personalization";
import {
  photoIssue,
  resolveProposal,
  type ColorPreference,
  type PersonalizationProposal,
} from "../../services/personalization-rules";
import { FillImage } from "../FillImage";
import { Icon } from "../Icons";
import { ProductPurchaseDialog } from "./ProductPurchaseDialog";
import { GeneratingPreview } from "./GeneratingPreview";
import s from "./PlanterPersonalization.module.css";

/** La imagen de cada propuesta se sirve desde /api/personalization/<id>/image. */
function proposalId(proposal: PersonalizationProposal | null) {
  return proposal?.image_url.match(
    /^\/api\/personalization\/([0-9a-f-]{36})\/image$/i,
  )?.[1];
}

export function PlanterPersonalization({
  initialColor = "auto",
  sectionId = "analiza",
}: { initialColor?: string; sectionId?: string } = {}) {
  const catalog = useResource<PersonalizationCapabilities>("personalization");
  const [photo, setPhoto] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [preference, setPreference] = useState(initialColor);
  /** Maceta elegida por el cliente, o "auto" para que se elija al azar. */
  const [model, setModel] = useState("auto");
  const [imageReady, setImageReady] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [consent, setConsent] = useState(false);
  const [seenProducts, setSeenProducts] = useState<string[]>([]);
  const controller = useRef<AbortController | null>(null);
  const [proposal, setProposal] = useState<PersonalizationProposal | null>(
    null,
  );
  const [purchase, setPurchase] = useState<PersonalizationProposal | null>(
    null,
  );
  const [purchaseReturn, setPurchaseReturn] = useState<string>();
  const restored = useRef(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const revision = useRef(0);
  const result = useRef<HTMLDivElement>(null);
  const inFlight = useRef(false);
  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview);
    },
    [preview],
  );
  useEffect(
    () => () => {
      revision.current++;
      controller.current?.abort();
    },
    [],
  );
  // Tras crear la cuenta o iniciar sesión, recupera la propuesta y abre la compra.
  useEffect(() => {
    const data = catalog.data;
    if (restored.current || !data) return;
    restored.current = true;
    const url = new URL(window.location.href);
    const id = url.searchParams.get("propuesta");
    if (!id) return;
    url.searchParams.delete("propuesta");
    window.history.replaceState(
      window.history.state,
      "",
      `${url.pathname}${url.search}${url.hash}`,
    );
    if (!/^[0-9a-f-]{36}$/i.test(id)) return;
    fetch(`/api/personalization/${id}`, { cache: "no-store", credentials: "same-origin" })
      .then((response) => (response.ok ? response.json() : null))
      .then((response: PersonalizationResponse | null) => {
        const ready =
          response?.status === "ready"
            ? resolveProposal(
                data.catalog,
                response.proposal.selection,
                {
                  mode: "selected",
                  color: response.proposal.selection.color,
                },
                response.proposal.image_url,
              )
            : null;
        if (!ready) {
          setNotice(
            "Tu propuesta anterior caducó. Sube tu foto para crear una nueva.",
          );
          return;
        }
        const restoredProposal = {
          ...ready,
          reason: response?.status === "ready" ? response.proposal.reason : "",
        };
        setPreference(ready.selection.color);
        setModel(ready.selection.product_id);
        setProposal(restoredProposal);
        setSeenProducts([ready.selection.product_id]);
        openPurchase(restoredProposal);
        result.current?.scrollIntoView({ block: "center" });
      })
      .catch(() => {});
    // openPurchase only reads stable values; run once when the catalog loads.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [catalog.data]);
  function openPurchase(next: PersonalizationProposal) {
    const id = proposalId(next);
    const url = new URL(window.location.href);
    if (id) url.searchParams.set("propuesta", id);
    url.hash = sectionId;
    setPurchaseReturn(`${url.pathname}${url.search}${url.hash}`);
    setPurchase(next);
  }
  const candidates = catalog.data?.catalog.candidates || [];
  const chosen = candidates.find((c) => c.product.id === model);
  const selectedModel = chosen ? model : "auto";
  // Con una maceta elegida, solo se ofrecen los colores que tiene esa maceta.
  const colors = (catalog.data?.catalog.colors || []).filter(
    (c) => !chosen || chosen.references.some((r) => r.color === c.name),
  );
  const selectedColor = colors.some((c) => c.name === preference)
    ? preference
    : "auto";
  const request: ColorPreference = {
    ...(selectedColor === "auto"
      ? { mode: "auto" as const }
      : { mode: "selected" as const, color: selectedColor }),
    ...(chosen ? { product_id: chosen.product.id } : {}),
  };
  // Al azar se recorren las macetas sin repetir; con una maceta elegida no hay límite.
  const roundDone =
    !chosen && seenProducts.length >= (candidates.length || 6);
  const currentProposal =
    proposal && catalog.data
      ? resolveProposal(
          catalog.data.catalog,
          proposal.selection,
          request,
          proposal.image_url,
        )
      : null;

  function clearResult() {
    revision.current++;
    setProposal(null);
    setPurchase(null);
    setNotice("");
    setError("");
    setSeenProducts([]);
  }
  function changePhoto(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    clearResult();
    setConsent(false);
    setImageReady(false);
    setPhoto(null);
    setPreview(null);
    if (photoIssue(file)) {
      setError("Selecciona una foto JPG, PNG o WebP de hasta 4 MB.");
      event.target.value = "";
      return;
    }
    setPhoto(file);
    setPreview(URL.createObjectURL(file));
  }
  async function generate(event?: FormEvent, restart = false) {
    event?.preventDefault();
    if (
      inFlight.current ||
      !photo ||
      !imageReady ||
      !catalog.data ||
      !consent ||
      !catalog.data.available
    )
      return;
    inFlight.current = true;
    const generation = ++revision.current;
    setPending(true);
    setError("");
    setNotice("");
    controller.current = new AbortController();
    const excludedProducts = restart || chosen ? [] : seenProducts;
    const preference = request;
    try {
      const response = await generatePersonalization(
        { photo, preference, excludedProducts, consent },
        catalog.data,
        {
          signal: controller.current.signal,
          onProgress: (message) => {
            if (generation === revision.current) setNotice(message);
          },
        },
      );
      if (generation !== revision.current) return;
      if (response.status === "unavailable") setNotice(response.message);
      else if (response.status === "ready") {
        const resolved = resolveProposal(
          catalog.data.catalog,
          response.proposal.selection,
          preference,
          response.proposal.image_url,
        );
        if (!resolved)
          throw new Error(
            "La propuesta no coincide con un producto y color disponibles. Intenta nuevamente.",
          );
        setProposal({ ...resolved, reason: response.proposal.reason });
        setSeenProducts([
          ...new Set([...excludedProducts, resolved.selection.product_id]),
        ]);
        setNotice(
          "Tu propuesta está lista. La imagen es una visualización generada; consulta las características reales en la ficha del producto.",
        );
      }
      result.current?.focus({ preventScroll: true });
    } catch (e) {
      if (generation === revision.current) {
        setNotice("");
        setError(
          e instanceof DOMException && e.name === "TimeoutError"
            ? "Tu propuesta está tardando demasiado. Intenta de nuevo más tarde."
            : errorMessage(e),
        );
      }
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  }
  return (
    <section
      className={s.section}
      id={sectionId}
      aria-label="Personalización de macetas"
    >
      <header className={s.header}>
        <div>
          <span className={s.kicker}>
            PLASTIMAD · TU ESPACIO, OTRA POSIBILIDAD
          </span>
          <h2>
            Imagina lo que <em>puede florecer.</em>
          </h2>
          <p>
            Tu jardín, patio o terraza. Una fotografía como punto de partida
            para encontrar la maceta que conecte con tu espacio.
          </p>
        </div>
        <span className={s.badge}>
          <span />{" "}
          {catalog.data?.available
            ? catalog.data.simulated
              ? "Modo de prueba"
              : "Personalización con IA"
            : "Pronto disponible"}
        </span>
      </header>
      <div className={s.workspace}>
        <form
          className={s.editor}
          onSubmit={generate}
          aria-label="Preparar mi personalización"
        >
          <div className={s.step}>
            <span>01</span>
            <h3>Muéstranos tu espacio</h3>
          </div>
          <p>Elige una foto clara de tu espacio vacío, con buena luz.</p>
          <div className={`${s.upload} ${preview ? s.hasPhoto : ""}`}>
            {preview ? (
              <FillImage
                key={preview}
                src={preview}
                sizes="(max-width: 760px) 90vw, 42vw"
                alt="Fotografía original de tu espacio"
                onLoad={() => setImageReady(true)}
                onError={() => {
                  clearResult();
                  setImageReady(false);
                  setPhoto(null);
                  setPreview(null);
                  if (fileInput.current) fileInput.current.value = "";
                  setError(
                    "No pudimos abrir esa imagen. Prueba con otra fotografía.",
                  );
                }}
              />
            ) : (
              <div className={s.uploadContent}>
                <span className={s.uploadIcon}>
                  <Icon name="upload" width={28} height={28} />
                </span>
                <strong>El comienzo de una nueva idea.</strong>
                <span>Sube una fotografía de tu espacio</span>
                <small>JPG, PNG o WebP · hasta 4 MB</small>
              </div>
            )}
            <input
              ref={fileInput}
              type="file"
              aria-label="Fotografía de tu espacio"
              accept="image/jpeg,image/png,image/webp"
              onChange={changePhoto}
              disabled={pending}
            />
          </div>
          <div className={s.photoActions}>
            <button
              type="button"
              className={s.secondary}
              disabled={pending}
              onClick={() => fileInput.current?.click()}
            >
              {preview ? "Cambiar fotografía" : "Seleccionar fotografía"}{" "}
              <Icon name="upload" />
            </button>
            {preview && (
              <button
                type="button"
                className={s.textButton}
                disabled={pending}
                onClick={() => {
                  clearResult();
                  setPhoto(null);
                  setPreview(null);
                  setImageReady(false);
                  if (fileInput.current) fileInput.current.value = "";
                }}
              >
                Quitar foto
              </button>
            )}
          </div>
          {preview && imageReady ? (
            <>
              <fieldset className={s.colorField} disabled={pending}>
                <legend>
                  <span className={s.stepNumber}>02</span> Elige tu maceta
                </legend>
                <div className={s.colorOptions}>
                  {candidates.map(({ product }) => (
                    <label
                      key={product.id}
                      className={selectedModel === product.id ? s.selected : ""}
                    >
                      <input
                        type="radio"
                        name="personalization-model"
                        value={product.id}
                        checked={selectedModel === product.id}
                        onChange={() => {
                          clearResult();
                          setModel(product.id);
                        }}
                      />
                      {product.name}
                    </label>
                  ))}
                  <label
                    className={`${s.autoColor} ${selectedModel === "auto" ? s.selected : ""}`}
                  >
                    <input
                      type="radio"
                      name="personalization-model"
                      value="auto"
                      checked={selectedModel === "auto"}
                      onChange={() => {
                        clearResult();
                        setModel("auto");
                      }}
                    />
                    <span aria-hidden="true">✦</span> Maceta al azar
                  </label>
                </div>
              </fieldset>
              <fieldset className={s.colorField} disabled={pending}>
                <legend>
                  <span className={s.stepNumber}>03</span> Elige el color
                </legend>
                <div className={s.colorOptions}>
                  {colors.map((color) => (
                    <label
                      key={color.name}
                      className={selectedColor === color.name ? s.selected : ""}
                    >
                      <input
                        type="radio"
                        name="personalization-color"
                        value={color.name}
                        checked={selectedColor === color.name}
                        onChange={() => {
                          clearResult();
                          setPreference(color.name);
                        }}
                      />
                      {color.hex && (
                        <span
                          className={s.swatch}
                          style={{ background: color.hex }}
                        />
                      )}
                      {color.name}
                    </label>
                  ))}
                  <label
                    className={`${s.autoColor} ${selectedColor === "auto" ? s.selected : ""}`}
                  >
                    <input
                      type="radio"
                      name="personalization-color"
                      value="auto"
                      checked={selectedColor === "auto"}
                      onChange={() => {
                        clearResult();
                        setPreference("auto");
                      }}
                    />
                    <span aria-hidden="true">✦</span> Color al azar
                  </label>
                </div>
              </fieldset>
            </>
          ) : (
            <p className={s.note}>
              Después de subir tu foto podrás elegir la maceta y su color, o
              dejar que te sorprendamos.
            </p>
          )}
          {catalog.loading && (
            <p role="status">Consultando los colores del catálogo…</p>
          )}
          {catalog.error && (
            <div className={s.error} role="alert">
              No pudimos consultar el catálogo.{" "}
              <button type="button" onClick={catalog.refresh}>
                Volver a intentar
              </button>
            </div>
          )}
          {error && (
            <p className={s.error} role="alert">
              {error}
            </p>
          )}
          {preview && imageReady && (
            <label className={s.consent}>
              <input
                type="checkbox"
                checked={consent}
                disabled={pending}
                onChange={(event) => setConsent(event.target.checked)}
              />
              <span>
                Autorizo a PLASTIMAD a usar esta foto para generar mi propuesta.
              </span>
            </label>
          )}
          {catalog.data && !catalog.data.available && (
            <p className={s.note} role="status">
              {catalog.data.message}
            </p>
          )}
          <button
            className={s.primary}
            disabled={
              !photo ||
              !imageReady ||
              !catalog.data ||
              Boolean(catalog.error) ||
              !catalog.data.available ||
              !consent ||
              roundDone ||
              pending
            }
          >
            {pending ? "Generando tu imagen…" : "Personalizar mi espacio"}{" "}
            <Icon />
          </button>
          <p className={s.privacy}>
            Tu foto solo se usa para crear tu propuesta, que estará disponible
            durante 24 horas.
          </p>
        </form>
        <div
          className={s.result}
          ref={result}
          tabIndex={-1}
          aria-label="Propuesta personalizada"
          aria-busy={pending}
        >
          <div className={s.resultTop}>
            <span className={s.kicker}>04 / TU PRÓXIMO ESPACIO</span>
            <span className={s.resultTag}>
              {pending
                ? "Generando"
                : currentProposal
                  ? "Propuesta"
                  : "Vista previa"}
            </span>
          </div>
          {pending ? (
            <GeneratingPreview photo={preview} />
          ) : currentProposal ? (
            <>
              <div className={s.generatedImage}>
                <FillImage
                  src={currentProposal.image_url}
                  alt="Propuesta personalizada para tu espacio"
                  sizes="(max-width:760px) 90vw, 42vw"
                />
              </div>
              <article className={s.product}>
                <span className={s.kicker}>LA MACETA DE TU PROPUESTA</span>
                <h3>{currentProposal.product.name}</h3>
                <p>{currentProposal.product.description}</p>
                {proposal?.reason && (
                  <p className={s.reason}>
                    <strong>Por qué esta maceta</strong>
                    <br />
                    {proposal.reason}
                  </p>
                )}
                <div className={s.buy}>
                  <div>
                    <span>
                      {currentProposal.product.name} · color{" "}
                      {currentProposal.selection.color}
                    </span>
                    <strong>
                      {currentProposal.product.price_cents
                        ? money(currentProposal.product.price_cents)
                        : "Precio a consultar"}
                    </strong>
                    <small>
                      Precio por unidad · IVA y transporte incluidos
                    </small>
                  </div>
                  <button
                    type="button"
                    className={s.primary}
                    disabled={pending || !currentProposal.product.price_cents}
                    onClick={() => openPurchase(currentProposal)}
                  >
                    Comprar esta maceta <Icon />
                  </button>
                </div>
              </article>
            </>
          ) : (
            <div className={s.empty}>
              <div className={s.emptyArt} aria-hidden="true">
                <Icon name="leaf" width={48} height={48} />
                <span>✦</span>
              </div>
              <h3>Aquí empieza otra posibilidad.</h3>
              <p>
                Aquí verás una maceta del catálogo integrada en tu espacio, con
                su color, su precio y la opción de comprarla.
              </p>
              <span className={s.emptyLabel}>
                Sin propuesta generada todavía
              </span>
            </div>
          )}
          <div className={s.information} role="status" aria-live="polite">
            <Icon name="sun" />
            <p>
              {notice ||
                catalog.data?.message ||
                "La propuesta utilizará una maceta real del catálogo y respetará el color que elijas."}
            </p>
          </div>
          <div className={s.resultActions}>
            <button
              type="button"
              className={s.secondary}
              disabled={!currentProposal || pending}
              onClick={() => generate(undefined, roundDone)}
            >
              <Icon name="rotate" />{" "}
              {chosen
                ? "Generar otra propuesta"
                : roundDone
                  ? "Volver a explorar"
                  : "Probar otra maceta"}
            </button>
          </div>
          <small className={s.note}>
            Visualización orientativa: el entorno y el tono pueden variar. Al
            comprar recibes el producto y color reales del catálogo, y la imagen
            de tu propuesta queda guardada en tu pedido.
          </small>
        </div>
      </div>
      <ProductPurchaseDialog
        proposal={purchase}
        personalizationId={proposalId(purchase)}
        destination={purchaseReturn}
        onClose={() => setPurchase(null)}
      />
    </section>
  );
}

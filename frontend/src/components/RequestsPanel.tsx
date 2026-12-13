import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { api, errorMessage, useResource } from "../services/api";
import { money } from "../services/catalog";
import { requestStatuses, requestTransitions, type RequestStatus } from "../services/request-rules";
import type { CommercialRequest, OrderLine, RequestEvent } from "../types/request";
import { Icon } from "./Icons";
import { FillImage } from "./FillImage";
import { ProductColorPreview } from "./storefront/ProductColorPreview";
import { Empty, Loading, Notice } from "./Shared";
import { RatingDialog } from "./RatingDialog";
import s from "./Orders.module.css";

/** Filtros visibles de la bandeja: lo pendiente, lo entregado y lo cancelado. */
const statusGroups = {
  pending: {
    label: "Por atender",
    statuses: [
      "new",
      "reviewing",
      "quoted",
      "confirmed",
      "preparing",
      "shipped",
    ],
  },
  done: { label: "Completados", statuses: ["delivered", "closed"] },
  cancelled: { label: "Cancelados", statuses: ["cancelled"] },
} satisfies Record<string, { label: string; statuses: RequestStatus[] }>;
type StatusGroup = keyof typeof statusGroups;
const inGroup = (status: RequestStatus, group: StatusGroup) =>
  (statusGroups[group].statuses as RequestStatus[]).includes(status);

/** Seguimiento de una compra, de la recepción a la entrega. */
const progressSteps = ["Recibido", "Confirmado", "Enviado", "Entregado"];
const progressIndex: Record<RequestStatus, number> = {
  new: 0,
  reviewing: 0,
  quoted: 0,
  confirmed: 1,
  preparing: 1,
  shipped: 2,
  delivered: 3,
  closed: 3,
  cancelled: -1,
};

/** Texto de cada botón de estado del administrador. */
const statusActions: Record<RequestStatus, string> = {
  new: "Volver a Por confirmar",
  reviewing: "Pasar a revisión",
  quoted: "Marcar como cotizada",
  confirmed: "Confirmar pedido",
  preparing: "Empezar preparación",
  shipped: "Marcar como enviado",
  delivered: "Marcar como entregado",
  closed: "Finalizar",
  cancelled: "Cancelar pedido",
};
const orderFlow: RequestStatus[] = ["confirmed", "shipped", "delivered"];

const shortId = (id: string) => id.slice(0, 8).toUpperCase();
const shortDate = (value: string) =>
  new Date(value).toLocaleDateString("es-EC");

function ProductThumb({
  src,
  name = "",
  color = "",
}: {
  src?: string | null;
  name?: string;
  color?: string;
}) {
  return (
    <span className={s.thumb}>
      {src?.startsWith("/") ? (
        <ProductColorPreview src={src} name={name} color={color} />
      ) : (
        <Icon name="leaf" width="22" height="22" aria-hidden="true" />
      )}
    </span>
  );
}
export function RequestsPanel({
  admin,
  userId,
  initialRequest = "",
}: {
  admin: boolean;
  userId: string;
  initialRequest?: string;
}) {
  const { data, error, loading, refresh } = useResource<{
    requests: CommercialRequest[];
  }>("requests");
  const [filter, setFilter] = useState<StatusGroup | "">("");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<string | null>(
    initialRequest || null,
  );
  const [mobileDetail, setMobileDetail] = useState(Boolean(initialRequest));
  useEffect(() => {
    const timer = setInterval(() => {
      if (!document.hidden) refresh();
    }, 5000);
    return () => clearInterval(timer);
  }, [refresh]);
  const found =
    data?.requests.filter((r) =>
      `${r.title} ${r.customer_name} ${r.customer_email} ${shortId(r.id)}`
        .toLowerCase()
        .includes(search.trim().toLowerCase()),
    ) || [];
  const rows = filter ? found.filter((r) => inGroup(r.status, filter)) : found;
  const chooseFilter = (group: StatusGroup | "") => {
    setFilter(group);
    setSelected(null);
    setMobileDetail(false);
  };
  // Remember the first result so a poll cannot switch conversations while typing.
  if (selected === null && rows.length > 0) setSelected(rows[0].id);
  const activeRequest = selected;
  return (
    <div className={`${s.root} ${mobileDetail ? s.conversationOpen : ""}`}>
      {admin && (
        <div className={s.toolbar}>
          <div className={`p-toolbar ${s.searchRow}`}>
            <input
              type="search"
              aria-label="Buscar pedidos"
              placeholder="Buscar por cliente, pedido o número…"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setSelected(null);
                setMobileDetail(false);
              }}
            />
          </div>
          <div className={s.filters} role="group" aria-label="Filtrar pedidos">
            {(
              [
                ["", "Todos"],
                ...Object.entries(statusGroups).map(([k, g]) => [k, g.label]),
              ] as [StatusGroup | "", string][]
            ).map(([group, label]) => (
              <button
                key={group || "all"}
                type="button"
                aria-pressed={filter === group}
                onClick={() => chooseFilter(group)}
              >
                {label}
                <small>
                  {group
                    ? found.filter((r) => inGroup(r.status, group)).length
                    : found.length}
                </small>
              </button>
            ))}
          </div>
        </div>
      )}
      {error && <Notice error>{error}</Notice>}
      {loading && <Loading />}
      <div
        className={`p-request-layout ${s.layout} ${mobileDetail ? s.detailOpen : ""}`}
      >
        <div className={`p-request-list ${s.list}`}>
          <div className={s.listHeading}>
            <span>{admin ? "Bandeja de pedidos" : "Tus pedidos"}</span>
            <small>{data ? rows.length : "…"}</small>
          </div>
          {rows.map((r) => (
            <button
              className={`p-request-item ${activeRequest === r.id ? "selected" : ""}`}
              key={r.id}
              aria-pressed={activeRequest === r.id}
              onClick={() => {
                setSelected(r.id);
                setMobileDetail(true);
              }}
            >
              <div>
                <span className={`p-badge ${r.status}`}>
                  {requestStatuses[r.status]}
                </span>
                <small>{shortDate(r.created_at)}</small>
              </div>
              <h3>{r.title}</h3>
              <p>
                {admin
                  ? r.customer_name
                  : r.items?.length
                    ? `${r.items.length} ${r.items.length === 1 ? "producto" : "productos"}`
                    : r.product_name || "Asesoría general"}
              </p>
              <footer>
                <span>#{shortId(r.id)}</span>
                <strong>
                  {r.estimated_total_cents
                    ? money(r.estimated_total_cents)
                    : "Por cotizar"}
                </strong>
              </footer>
            </button>
          ))}
          {!loading && !error && !rows.length && (
            <Empty>
              {search || filter
                ? "No hay pedidos que coincidan con la búsqueda."
                : "Todavía no hay pedidos. Al comprar, aparecerán aquí con su conversación."}
              {!admin && (
                <Link className="p-link" to="/#coleccion">
                  Ver macetas ↗
                </Link>
              )}
            </Empty>
          )}
        </div>
        {activeRequest && (
          <RequestDetail
            key={activeRequest}
            id={activeRequest}
            admin={admin}
            userId={userId}
            onBack={() => setMobileDetail(false)}
            onUpdate={refresh}
          />
        )}
      </div>
    </div>
  );
}
function RequestDetail({
  id,
  admin,
  userId,
  onUpdate,
  onBack,
}: {
  id: string;
  admin: boolean;
  userId: string;
  onUpdate: () => void;
  onBack: () => void;
}) {
  const { data, error, loading, refresh } = useResource<{
    request: CommercialRequest;
    events: RequestEvent[];
  }>(`requests/${id}`);
  useEffect(() => {
    const timer = setInterval(() => {
      if (!document.hidden) refresh();
    }, 5000);
    return () => clearInterval(timer);
  }, [refresh]);
  const [notice, setNotice] = useState("");
  const [pending, setPending] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [ratingClosed, setRatingClosed] = useState(false);
  const [ratingError, setRatingError] = useState("");
  const timeline = useRef<HTMLDivElement>(null);
  const followMessages = useRef(true);
  useEffect(() => {
    if (timeline.current && followMessages.current)
      timeline.current.scrollTop = timeline.current.scrollHeight;
  }, [data?.events.length]);
  async function send(change: { status?: RequestStatus; message?: string }) {
    setPending(true);
    setNotice("");
    try {
      await api(`requests/${id}`, "PATCH", {
        status: change.status,
        message: change.message || "",
        internal: false,
      });
      followMessages.current = true;
      refresh();
      onUpdate();
      return true;
    } catch (e) {
      setNotice(errorMessage(e));
      return false;
    } finally {
      setPending(false);
    }
  }
  async function sendRating(rating: number) {
    setPending(true);
    setRatingError("");
    try {
      await api(`requests/${id}`, "PATCH", { rating });
      followMessages.current = true;
      refresh();
      onUpdate();
    } catch (e) {
      setRatingError(errorMessage(e));
    } finally {
      setPending(false);
    }
  }
  async function sendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const element = event.currentTarget;
    const message = String(new FormData(element).get("message") || "").trim();
    if (message && (await send({ message }))) element.reset();
  }
  async function changeStatus(status: RequestStatus) {
    setConfirmCancel(false);
    await send({ status });
  }
  if (loading || error || !data)
    return (
      <section className={`p-card ${s.detail}`}>
        <button className={`p-link ${s.back}`} onClick={onBack}>
          ← Volver a pedidos
        </button>
        {loading ? <Loading /> : error ? <Notice error>{error}</Notice> : null}
      </section>
    );
  const r = data.request;
  const isOrder = Boolean(r.delivery);
  const isOpen = !["closed", "cancelled"].includes(r.status);
  // La conversación sigue abierta después de Entregado; solo se cierra al cancelar.
  const canMessage = admin || r.status !== "cancelled";
  const transitions = admin ? requestTransitions[r.status] : [];
  const reopen = r.status === "delivered" && transitions.includes("shipped");
  const advance: RequestStatus[] = reopen
    ? []
    : transitions.filter((t) => t !== "cancelled");
  const main = isOrder
    ? (orderFlow.find((t) => advance.includes(t)) ?? advance[0])
    : advance[0];
  const canCancel = admin
    ? transitions.includes("cancelled")
    : r.payment_method === "cod" &&
      isOpen &&
      !["shipped", "delivered"].includes(r.status);
  const snapshot = r.product_snapshot;
  const lines: (OrderLine & { detail: string })[] = r.items?.length
    ? r.items.map((item) => ({ ...item, detail: item.color }))
    : snapshot
      ? [
          {
            product_id: snapshot.id,
            name: snapshot.name,
            color: r.color,
            quantity: r.quantity,
            unit_price_cents: r.unit_price_cents || snapshot.price_cents,
            subtotal_cents:
              (r.unit_price_cents || snapshot.price_cents) * r.quantity,
            image_url: snapshot.image_url,
            detail: [r.color, r.size, r.finish].filter(Boolean).join(" · "),
          },
        ]
      : [];
  const fromProposal = Boolean(
    r.analysis_context?.startsWith("Personalización con IA"),
  );
  const reached = progressIndex[r.status];
  const complete = ["delivered", "closed"].includes(r.status);
  const total = r.estimated_total_cents
    ? money(r.estimated_total_cents)
    : "Por cotizar";
  const cancelControl = canCancel && (
    <div className={s.cancel}>
      {confirmCancel ? (
        <div className={s.cancelAsk} role="alert">
          <p>
            {admin
              ? `¿Cancelar ${isOrder ? "este pedido" : "esta solicitud"}? El cliente lo verá en su conversación.`
              : "¿Seguro que quieres cancelar tu pedido?"}
          </p>
          <div>
            <button
              type="button"
              className={`p-button ${s.danger}`}
              disabled={pending}
              onClick={() => changeStatus("cancelled")}
            >
              Sí, cancelar
            </button>
            <button
              type="button"
              className="p-link"
              onClick={() => setConfirmCancel(false)}
            >
              No, mantenerlo
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          className={`p-link ${s.cancelLink}`}
          onClick={() => setConfirmCancel(true)}
        >
          {admin
            ? `Cancelar ${isOrder ? "pedido" : "solicitud"}`
            : "Cancelar mi pedido"}
        </button>
      )}
    </div>
  );
  return (
    <section
      className={`p-card p-detail ${s.detail}`}
      aria-label="Pedido y conversación"
    >
      <button className={`p-link ${s.back}`} onClick={onBack}>
        ← Volver a pedidos
      </button>
      <header className={s.detailHeading}>
        <div>
          <span className="p-kicker">
            {isOrder ? "PEDIDO" : "SOLICITUD"} #{shortId(id)} ·{" "}
            {shortDate(r.created_at)}
          </span>
          <h2>{r.title}</h2>
          {admin && (
            <p className="p-muted">
              {r.customer_name} ·{" "}
              <a href={`mailto:${r.customer_email}`}>{r.customer_email}</a>
            </p>
          )}
        </div>
        <div className={s.total}>
          <span className={`p-badge ${r.status}`}>
            {requestStatuses[r.status]}
          </span>
          <strong>{total}</strong>
        </div>
      </header>
      {!admin && (
        <RatingDialog
          open={r.status === "delivered" && !r.rating && !ratingClosed}
          pending={pending}
          error={ratingError}
          onSubmit={sendRating}
          onClose={() => setRatingClosed(true)}
        />
      )}
      {isOrder && r.status !== "cancelled" && (
        <ol className={s.steps} aria-label="Seguimiento del pedido">
          {progressSteps.map((label, i) => {
            const done = i < reached || (complete && i === reached);
            return (
              <li
                key={label}
                className={done ? s.done : i === reached ? s.current : ""}
                aria-current={i === reached && !complete ? "step" : undefined}
              >
                <span>
                  {done ? (
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.4"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d="m5 12.5 4.5 4.5L19 7.5" />
                    </svg>
                  ) : (
                    i + 1
                  )}
                </span>
                {label}
              </li>
            );
          })}
        </ol>
      )}
      {r.status === "cancelled" && (
        <p className={s.cancelled}>
          {isOrder
            ? "Este pedido fue cancelado."
            : "Esta solicitud fue cancelada."}{" "}
          El historial de mensajes sigue disponible.
        </p>
      )}
      <div className={s.body}>
        <div className={s.info}>
          {admin && advance.length > 0 && (
            <section className={`${s.block} ${s.manage}`}>
              <h3>Siguiente paso</h3>
              <div className={s.manageActions}>
                {advance.map((status) => (
                  <button
                    key={status}
                    type="button"
                    className={`p-button ${status === main ? "" : "p-secondary"}`}
                    disabled={pending}
                    onClick={() => changeStatus(status)}
                  >
                    {statusActions[status]}
                  </button>
                ))}
              </div>
              {cancelControl}
            </section>
          )}
          {admin && reopen && (
            <section className={`${s.block} ${s.manage}`}>
              <h3>Pedido entregado</h3>
              <p className="p-muted">
                La conversación sigue abierta. Si lo marcaste por error, puedes
                reabrirlo.
              </p>
              <div className={s.manageActions}>
                <button
                  type="button"
                  className="p-button p-secondary"
                  disabled={pending}
                  onClick={() => changeStatus("shipped")}
                >
                  Reabrir pedido (volver a Enviado)
                </button>
              </div>
            </section>
          )}
          <section className={s.block}>
            <h3>{isOrder ? "Productos" : "Detalle de la solicitud"}</h3>
            <ul className={s.lines}>
              {lines.map((line) => (
                <li key={`${line.product_id}:${line.color}`}>
                  <ProductThumb
                    src={line.image_url}
                    name={line.name}
                    color={line.color}
                  />
                  <div>
                    <strong>{line.name}</strong>
                    {line.detail && <span>{line.detail}</span>}
                    <span>
                      {line.quantity} × {money(line.unit_price_cents)}
                    </span>
                    {r.rating ? (
                      <span
                        className={s.rated}
                        aria-label={`Calificación: ${r.rating} de 5 estrellas`}
                      >
                        {"★".repeat(r.rating)}
                        {"☆".repeat(5 - r.rating)}{" "}
                        <small>
                          {admin ? "Calificó" : "Tu calificación"}: {r.rating}{" "}
                          de 5
                        </small>
                      </span>
                    ) : null}
                  </div>
                  <b>{money(line.subtotal_cents)}</b>
                </li>
              ))}
              {!lines.length && (
                <li>
                  <ProductThumb />
                  <div>
                    <strong>Asesoría general</strong>
                    <span>
                      {r.quantity} {r.quantity === 1 ? "unidad" : "unidades"}
                    </span>
                  </div>
                </li>
              )}
            </ul>
            {!isOrder && r.description && (
              <p className={`p-prewrap ${s.request}`}>{r.description}</p>
            )}
            <div className={s.sum}>
              <span>{isOrder ? "Total del pedido" : "Estimación"}</span>
              <strong>{total}</strong>
            </div>
            {isOrder && (
              <p className={s.hint}>
                IVA y transporte incluidos. La entrega se coordina en esta
                conversación.
              </p>
            )}
          </section>
          {r.analysis_id && (
            <section className={s.block}>
              <h3>
                {fromProposal ? "Propuesta creada con IA" : "Foto del espacio"}
              </h3>
              <a
                className={s.proposal}
                href={`/api/analyses/${r.analysis_id}/image`}
                target="_blank"
                rel="noreferrer"
                aria-label="Abrir la imagen en tamaño completo"
              >
                <FillImage
                  src={`/api/analyses/${r.analysis_id}/image`}
                  alt={
                    fromProposal
                      ? `Propuesta con IA: ${lines[0]?.name || "maceta"} en el espacio del cliente`
                      : "Fotografía del espacio del cliente"
                  }
                  sizes="(max-width: 700px) 90vw, 300px"
                />
              </a>
              {r.analysis_summary && (
                <p className={s.hint}>{r.analysis_summary}</p>
              )}
              <p className={s.hint}>
                {fromProposal
                  ? admin
                    ? "El cliente compró la maceta tal como aparece en esta imagen. Tócala para verla en tamaño completo."
                    : "Así se verá tu maceta en tu espacio. Tócala para verla en tamaño completo."
                  : "Tócala para verla en tamaño completo."}
              </p>
            </section>
          )}
          {r.delivery && (
            <section className={s.block}>
              <h3>Entrega y pago</h3>
              <dl className={s.facts}>
                <div>
                  <dt>Recibe</dt>
                  <dd>{r.delivery.full_name}</dd>
                </div>
                <div>
                  <dt>Teléfono</dt>
                  <dd>
                    <a href={`tel:${r.delivery.phone.replace(/[^\d+]/g, "")}`}>
                      {r.delivery.phone}
                    </a>
                  </dd>
                </div>
                <div>
                  <dt>Dirección</dt>
                  <dd>
                    {r.delivery.city} · {r.delivery.address}
                  </dd>
                </div>
                {r.delivery.reference && (
                  <div>
                    <dt>Referencia</dt>
                    <dd>{r.delivery.reference}</dd>
                  </div>
                )}
                <div>
                  <dt>Pago</dt>
                  <dd>
                    Contraentrega ·{" "}
                    {admin ? "se cobra al entregar" : "pagas al recibir"}
                  </dd>
                </div>
              </dl>
            </section>
          )}
          {!admin && cancelControl}
          {admin && !advance.length && cancelControl}
        </div>
        <div className={s.chat}>
          <h3 className={s.conversationHeading}>
            {admin
              ? "Conversación con el cliente"
              : "Conversación con PLASTIMAD"}
          </h3>
          <div
            className={s.timeline}
            ref={timeline}
            role="log"
            aria-label="Mensajes del pedido"
            aria-live="polite"
            aria-relevant="additions"
            tabIndex={0}
            onScroll={(e) => {
              const el = e.currentTarget;
              followMessages.current =
                el.scrollHeight - el.scrollTop - el.clientHeight < 60;
            }}
          >
            {data.events.length === 0 && (
              <p className="p-muted">Todavía no hay mensajes en este pedido.</p>
            )}
            {data.events.map((e) => {
              const when = new Date(e.created_at).toLocaleString("es-EC", {
                dateStyle: "medium",
                timeStyle: "short",
              });
              const mine = e.author_id === userId;
              if (e.status && !e.system && e.message === "Estado actualizado.")
                return (
                  <p key={e.id} className={s.statusEvent}>
                    Estado: <strong>{requestStatuses[e.status]}</strong>
                    {admin && ` · ${mine ? "tú" : e.author_name}`} ·{" "}
                    <time>{when}</time>
                  </p>
                );
              return (
                <article
                  key={e.id}
                  className={
                    e.internal
                      ? s.internal
                      : e.system
                        ? s.system
                        : mine
                          ? s.sent
                          : undefined
                  }
                >
                  <div>
                    <strong>
                      {e.system
                        ? "PLASTIMAD · mensaje automático"
                        : mine
                          ? "Tú"
                          : e.author_name}
                      {e.internal && " · Nota interna"}
                    </strong>
                    <time>{when}</time>
                  </div>
                  <p className="p-prewrap">{e.message}</p>
                  {e.status && !e.system && (
                    <small>Estado: {requestStatuses[e.status]}</small>
                  )}
                </article>
              );
            })}
          </div>
          {canMessage ? (
            <form className={`p-form ${s.composer}`} onSubmit={sendMessage}>
              <textarea
                name="message"
                aria-label={
                  admin ? "Mensaje al cliente" : "Escribir a PLASTIMAD"
                }
                maxLength={3000}
                rows={2}
                required
                placeholder={
                  admin
                    ? "Escribe tu mensaje al cliente…"
                    : "Escribe tu mensaje a PLASTIMAD…"
                }
                onKeyDown={(e) => {
                  if (e.key === "Enter" && (e.ctrlKey || e.metaKey))
                    e.currentTarget.form?.requestSubmit();
                }}
              />
              <div className={s.composerFoot}>
                <small>
                  {admin
                    ? "El cliente verá tu mensaje en su cuenta."
                    : "Te responderemos aquí mismo."}
                </small>
                <button className="p-button" disabled={pending}>
                  {pending ? "Enviando…" : "Enviar mensaje"}
                </button>
              </div>
            </form>
          ) : (
            <p className="p-notice">
              Este pedido está cancelado. Puedes consultar el historial de
              mensajes.
            </p>
          )}
          {notice && <Notice error>{notice}</Notice>}
        </div>
      </div>
    </section>
  );
}

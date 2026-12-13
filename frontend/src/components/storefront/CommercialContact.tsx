import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api, errorMessage, useResource } from "../../services/api";
import { money } from "../../services/catalog";
import { deliveryFields, deliveryIssues } from "../../services/checkout-rules";
import type { Product } from "../../types/product";
import type { User } from "../../types/user";
import { Icon } from "../Icons";
import s from "./LandingFeatures.module.css";

/** Invitación a crear cuenta o entrar, volviendo después a la compra. */
export function Access({ section, destination }: { section: string; destination?: string }) {
  const next = encodeURIComponent(destination || `/#${section}`);
  return (
    <div className={s.access}>
      <p>Crea tu cuenta para continuar con la compra y consultar el estado de tu solicitud.</p>
      <Link to={`/registro?next=${next}`} className={s.button}>
        Crear cuenta y continuar <Icon />
      </Link>
      <Link className={s.textLink} to={`/acceso?next=${next}`}>
        Ya tengo cuenta ↗
      </Link>
    </div>
  );
}

export type PurchaseLine = { product: Product; color: string; quantity: number };
export type CheckoutReceipt = { id: string; total_cents: number };
const fieldNames = deliveryFields.map((f) => f.name);

/** Formulario único de compra contraentrega: una maceta («Comprar ahora») o todo el carrito. */
export function CommercialContact({
  product,
  published,
  color,
  quantity,
  items,
  checkoutKey: providedKey,
  destination,
  personalizationId,
  onComplete,
  onPendingChange,
}: {
  product?: Product;
  published: boolean;
  color?: string;
  quantity?: number;
  items?: PurchaseLine[];
  checkoutKey?: string;
  destination?: string;
  /** Propuesta con IA: su imagen queda guardada en el pedido. */
  personalizationId?: string;
  onComplete?: (receipt: CheckoutReceipt) => void;
  onPendingChange?: (pending: boolean) => void;
}) {
  const navigate = useNavigate();
  const lines = items || (product ? [{ product, color: color || "", quantity: quantity || 1 }] : []);
  const total = lines.reduce((sum, line) => sum + line.product.price_cents * line.quantity, 0);
  const session = useResource<{ user: User | null }>("auth/session");
  const refreshSession = session.refresh;
  // Si inicia o cierra sesión en otra pestaña, el formulario se actualiza al volver.
  useEffect(() => {
    const refresh = () => {
      if (!document.hidden) refreshSession();
    };
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [refreshSession]);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [deliveryDraft, setDeliveryDraft] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState<CheckoutReceipt | null>(null);
  const [checkoutKey] = useState(() => crypto.randomUUID());
  const returnTo =
    destination ||
    (product
      ? `/?${new URLSearchParams({ producto: product.id, color: color || "", cantidad: String(quantity || 1), comprar: "1" })}#coleccion`
      : "/carrito?comprar=1#finalizar");

  async function switchAccount() {
    setPending(true);
    setError("");
    try {
      await api("auth/logout", "POST", {});
      navigate(`/acceso?next=${encodeURIComponent(returnTo)}`);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setPending(false);
    }
  }

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const delivery = Object.fromEntries(fieldNames.map((key) => [key, String(form.get(key) || "")]));
    // Mismas reglas que el servidor: se avisa antes de enviar.
    const issues = deliveryIssues(delivery);
    if (issues.length) {
      setError(issues[0]);
      return;
    }
    setPending(true);
    onPendingChange?.(true);
    setError("");
    try {
      // Otra pestaña pudo entrar como administrador después de abrir este formulario.
      const current = await api<{ user: User | null }>("auth/session");
      if (!current.user || current.user.role !== "customer") {
        session.refresh();
        throw new Error(
          current.user
            ? "Estás usando una cuenta de administrador. Entra con una cuenta de cliente para comprar."
            : "Tu sesión terminó. Inicia sesión con tu cuenta de cliente para continuar.",
        );
      }
      if (current.user.id !== session.data?.user?.id) {
        session.refresh();
        throw new Error("La cuenta cambió en otra pestaña. Revisa tus datos y vuelve a confirmar el pedido.");
      }
      const result = await api<CheckoutReceipt>("checkout", "POST", {
        ...(items
          ? {
              items: lines.map((line) => ({
                product_id: line.product.id,
                color: line.color,
                quantity: line.quantity,
              })),
              expected_total_cents: total,
            }
          : {
              product_id: product!.id,
              color,
              quantity,
              ...(personalizationId ? { personalization_id: personalizationId } : {}),
            }),
        checkout_key: providedKey || checkoutKey,
        payment_method: "cod",
        delivery,
      });
      setSaved(result);
      onComplete?.(result);
    } catch (e) {
      setError(errorMessage(e));
      session.refresh();
    } finally {
      setPending(false);
      onPendingChange?.(false);
    }
  }

  if (saved)
    return (
      <div className={s.success} role="status">
        <Icon name="leaf" />
        <h3>¡Gracias por tu compra!</h3>
        <p>Tu pedido #{saved.id.slice(0, 8).toUpperCase()} fue registrado correctamente.</p>
        <p>
          {lines.map((line) => (
            <span key={`${line.product.id}:${line.color}`} style={{ display: "block" }}>
              {line.product.name} · {line.color} · {line.quantity} {line.quantity === 1 ? "unidad" : "unidades"}
            </span>
          ))}
          <br />
          <strong>Total a pagar: {money(saved.total_cents)}</strong>
        </p>
        <p>
          IVA y transporte incluidos. Pagas al recibir. El equipo coordinará contigo la fecha de entrega desde la
          conversación de este pedido. Ya tienes un mensaje automático con el resumen de tu compra.
        </p>
        <Link className={s.button} to={`/panel?view=requests&pedido=${saved.id}`}>
          Ver mi pedido y mensajes <Icon />
        </Link>
      </div>
    );
  return (
    <div className={s.contact}>
      {!items && (
        <p className={s.selection}>
          {lines.map((line) => (
            <span key={`${line.product.id}:${line.color}`} style={{ display: "block" }}>
              {line.product.name}
              <br />
              <strong>
                {line.color} · {line.quantity} {line.quantity === 1 ? "unidad" : "unidades"}
              </strong>
            </span>
          ))}
        </p>
      )}
      {session.loading ? (
        <p role="status">Comprobando tu cuenta…</p>
      ) : session.error ? (
        <p role="alert" className={s.error}>
          {session.error}
        </p>
      ) : !session.data?.user ? (
        <Access section="coleccion" destination={returnTo} />
      ) : session.data.user.role === "administrator" ? (
        <div className={s.access}>
          <h3>Compra con una cuenta de cliente</h3>
          <p>
            Tienes abierta la cuenta de administrador ({session.data.user.email}). Para realizar una compra, entra
            con tu cuenta de cliente.
          </p>
          <p>
            Las pestañas del mismo navegador comparten sesión. Para probar ambos roles a la vez, abre la cuenta de
            cliente en una ventana privada.
          </p>
          <button className={s.button} onClick={switchAccount} disabled={pending}>
            {pending ? "Cambiando de cuenta…" : "Entrar como cliente"} <Icon />
          </button>
          <p className={s.note}>
            Al cambiar de cuenta se cierra la sesión de administrador en este navegador. Conservamos la selección de
            productos; completarás los datos de entrega después de entrar.
          </p>
          <Link to="/admin?view=requests" className={s.textLink}>
            Volver a administración ↗
          </Link>
          {error && (
            <p role="alert" className={s.error}>
              {error}
            </p>
          )}
        </div>
      ) : (
        <form
          onSubmit={send}
          className={s.form}
          onChange={(e) => {
            const values = new FormData(e.currentTarget);
            setDeliveryDraft(Object.fromEntries(fieldNames.map((key) => [key, String(values.get(key) || "")])));
          }}
        >
          <h3>Datos para la entrega</h3>
          <p className={s.note}>Compras con: {session.data.user.email}</p>
          <label>
            Nombre de quien recibe
            <input
              name="full_name"
              autoComplete="name"
              defaultValue={deliveryDraft.full_name ?? session.data.user.name}
              minLength={3}
              maxLength={100}
              required
            />
          </label>
          <label>
            Teléfono de contacto
            <input
              name="phone"
              type="tel"
              autoComplete="tel"
              inputMode="numeric"
              pattern="\d{10}"
              title="10 dígitos, solo números"
              placeholder="0991234567"
              defaultValue={deliveryDraft.phone ?? session.data.user.phone}
              minLength={10}
              maxLength={10}
              onInput={(e) => {
                e.currentTarget.value = e.currentTarget.value.replace(/\D/g, "");
              }}
              required
            />
          </label>
          <label>
            Ciudad o sector
            <input
              name="city"
              defaultValue={deliveryDraft.city}
              autoComplete="address-level2"
              minLength={2}
              maxLength={100}
              required
            />
          </label>
          <label>
            Dirección de entrega
            <textarea
              name="address"
              defaultValue={deliveryDraft.address}
              autoComplete="street-address"
              minLength={10}
              maxLength={350}
              required
              placeholder="Calles, número de casa o edificio y sector"
            />
          </label>
          <label>
            Referencia del lugar
            <textarea
              name="reference"
              defaultValue={deliveryDraft.reference}
              minLength={5}
              maxLength={350}
              required
              placeholder="Un punto de referencia para encontrarte"
            />
          </label>
          {!items && (
            <p className={s.selection}>
              <strong>Total a pagar: {money(total)}</strong>
              <small className={s.included}>
                IVA y transporte incluidos. Pagas al recibir; la fecha de entrega se coordina en los mensajes del
                pedido.
              </small>
            </p>
          )}
          {error && (
            <p role="alert" className={s.error}>
              {error}
            </p>
          )}
          <button className={s.button} disabled={pending || !published}>
            {pending ? "Registrando pedido…" : "Confirmar pedido contraentrega"}
            <Icon />
          </button>
        </form>
      )}
    </div>
  );
}

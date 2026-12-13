import { useEffect, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { api, errorMessage, useResource } from "../services/api";
import { SUPPORT_EMAIL, type User } from "../types/user";
import { Empty, Loading, Notice } from "./Shared";
export function UsersPanel() {
  const { data, error, loading, refresh } = useResource<{ users: User[] }>(
    "users",
  );
  const [selected, setSelected] = useState<User | null>(null);
  const [search, setSearch] = useState("");
  const [notice, setNotice] = useState("");
  const [pending, setPending] = useState(false);
  const [confirmOff, setConfirmOff] = useState(false);
  useEffect(() => {
    const timer = setInterval(() => {
      if (!document.hidden) refresh();
    }, 10000);
    return () => clearInterval(timer);
  }, [refresh]);
  const date = (value: string) =>
    new Date(value).toLocaleString("es-EC", {
      dateStyle: "short",
      timeStyle: "short",
      timeZone: "America/Guayaquil",
    });
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setNotice("");
    const form = new FormData(event.currentTarget);
    if (!selected) return;
    try {
      await api(`users/${selected.id}`, "PATCH", {
        name: form.get("name"),
        active: selected.active,
      });
      setSelected(null);
      refresh();
    } catch (e) {
      setNotice(errorMessage(e));
    } finally {
      setPending(false);
    }
  }
  async function setActive(target: User, active: boolean) {
    setPending(true);
    setNotice("");
    try {
      await api(`users/${target.id}`, "PATCH", {
        name: target.name,
        active,
      });
      setSelected(null);
      setConfirmOff(false);
      refresh();
    } catch (e) {
      setNotice(errorMessage(e));
    } finally {
      setPending(false);
    }
  }
  const user = selected;
  return (
    <>
      <div className="p-toolbar">
        <input
          placeholder="Buscar nombre o correo…"
          aria-label="Buscar usuarios"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>
      <p className="p-notice">
        Las cuentas nuevas aparecen automáticamente cuando el cliente se
        registra desde el inicio de sesión. Puedes comprobar su fecha de
        registro y último acceso. Las contraseñas están protegidas y no se
        muestran.
      </p>
      {error && <Notice error>{error}</Notice>}
      {loading && <Loading />}
      {selected && (
        <section className="p-card">
          <div className="p-card-heading">
            <h2>Gestionar usuario</h2>
            <button className="p-link" onClick={() => setSelected(null)}>
              Cerrar ✕
            </button>
          </div>
          <form className="p-form" key={user?.id} onSubmit={save}>
            <label>
              Nombre
              <input
                name="name"
                defaultValue={user?.name}
                required
                minLength={2}
                maxLength={100}
              />
            </label>
            {user && (
              <div className="p-account-state">
                <div>
                  <strong>
                    {user.role === "administrator"
                      ? "Administrador"
                      : "Cliente"}
                  </strong>
                  <span
                    className={`p-badge ${user.active ? "closed" : "cancelled"}`}
                  >
                    {user.active ? "Cuenta activa" : "Cuenta desactivada"}
                  </span>
                </div>
                {user.role === "administrator" ? (
                  <small>
                    Es el único administrador y su cuenta no se puede
                    desactivar.
                  </small>
                ) : user.active ? (
                  <>
                    <small>
                      Si la desactivas, no podrá ingresar y verá un mensaje para
                      contactar a {SUPPORT_EMAIL}.
                    </small>
                    {confirmOff ? (
                      <div className="p-account-confirm">
                        <span>¿Desactivar la cuenta de {user.name}?</span>
                        <button
                          type="button"
                          className="p-account-off"
                          disabled={pending}
                          onClick={() => setActive(user, false)}
                        >
                          {pending ? "Desactivando…" : "Sí, desactivar"}
                        </button>
                        <button
                          type="button"
                          className="p-link"
                          onClick={() => setConfirmOff(false)}
                        >
                          No
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        className="p-account-off"
                        onClick={() => setConfirmOff(true)}
                      >
                        Desactivar cuenta
                      </button>
                    )}
                  </>
                ) : (
                  <>
                    <small>
                      El usuario no puede ingresar. Actívala cuando se haya
                      resuelto el caso.
                    </small>
                    <button
                      type="button"
                      className="p-account-on"
                      disabled={pending}
                      onClick={() => setActive(user, true)}
                    >
                      Activar cuenta
                    </button>
                  </>
                )}
              </div>
            )}
            {notice && <Notice error>{notice}</Notice>}
            <button className="p-button" disabled={pending}>
              {pending ? "Guardando…" : "Guardar usuario"}
            </button>
          </form>
        </section>
      )}
      <div className="p-table-wrap">
        <table className="p-table">
          <thead>
            <tr>
              <th>Usuario</th>
              <th>Contacto</th>
              <th>Rol</th>
              <th>Estado</th>
              <th>Registro / último acceso</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {data?.users
              .filter((u) =>
                `${u.name} ${u.email}`
                  .toLowerCase()
                  .includes(search.toLowerCase()),
              )
              .map((u) => (
                <tr key={u.id}>
                  <td>
                    <strong>{u.name}</strong>
                    <small>{u.company || "Sin empresa"}</small>
                  </td>
                  <td>
                    {u.email}
                    <small>{u.phone}</small>
                  </td>
                  <td>
                    {u.role === "administrator" ? "Administrador" : "Cliente"}
                  </td>
                  <td>
                    <span
                      className={`p-badge ${u.active ? "closed" : "cancelled"}`}
                    >
                      {u.active ? "Activo" : "Inactivo"}
                    </span>
                  </td>
                  <td>
                    <time dateTime={u.created_at}>{date(u.created_at)}</time>
                    <small>
                      {u.last_login_at
                        ? `Acceso: ${date(u.last_login_at)}`
                        : "Sin accesos registrados desde esta actualización"}
                    </small>
                  </td>
                  <td>
                    <button
                      className="p-link"
                      onClick={() => {
                        setSelected(u);
                        setConfirmOff(false);
                        setNotice("");
                      }}
                    >
                      Gestionar ↗
                    </button>
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>
      {data?.users.length === 0 && <Empty>No hay usuarios registrados.</Empty>}
    </>
  );
}
export function ProfilePanel({
  user,
  onUpdate,
}: {
  user: User;
  onUpdate: (u: User) => void;
}) {
  const navigate = useNavigate();
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  async function save(
    event: FormEvent<HTMLFormElement>,
    kind: "profile" | "password",
  ) {
    event.preventDefault();
    setPending(true);
    setError("");
    setMessage("");
    try {
      const result = await api<{ user: User }>(
        `auth/${kind}`,
        "POST",
        Object.fromEntries(new FormData(event.currentTarget)),
      );
      if (kind === "profile") {
        onUpdate(result.user);
        setMessage("Tu perfil se ha actualizado.");
      } else {
        navigate("/acceso", { replace: true });
      }
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setPending(false);
    }
  }
  return (
    <div className="p-two p-align-start">
      <section className="p-card">
        <h2>Tu información</h2>
        <form className="p-form" onSubmit={(e) => save(e, "profile")}>
          <label>
            Nombre
            <input
              name="name"
              defaultValue={user.name}
              minLength={2}
              maxLength={100}
              required
            />
          </label>
          <label>
            Correo
            <input value={user.email} disabled />
            <small>
              El correo identifica tu cuenta y no se cambia desde este
              formulario.
            </small>
          </label>
          <label>
            Teléfono
            <input
              name="phone"
              type="tel"
              defaultValue={user.phone}
              maxLength={40}
            />
          </label>
          <label>
            Empresa
            <input name="company" defaultValue={user.company} maxLength={120} />
          </label>
          <button className="p-button" disabled={pending}>
            Guardar perfil
          </button>
        </form>
      </section>
      <section className="p-card">
        <h2>Seguridad de tu cuenta</h2>
        <p className="p-muted">
          Al cambiar la contraseña, se cierran todas tus sesiones.
        </p>
        <form className="p-form" onSubmit={(e) => save(e, "password")}>
          <label>
            Contraseña actual
            <input
              name="current"
              type="password"
              autoComplete="current-password"
              required
            />
          </label>
          <label>
            Nueva contraseña
            <input
              name="password"
              type="password"
              autoComplete="new-password"
              minLength={12}
              maxLength={128}
              required
            />
            <small>Al menos 12 caracteres.</small>
          </label>
          <button className="p-button p-secondary" disabled={pending}>
            Actualizar contraseña
          </button>
        </form>
        {message && <Notice>{message}</Notice>}
        {error && <Notice error>{error}</Notice>}
      </section>
    </div>
  );
}

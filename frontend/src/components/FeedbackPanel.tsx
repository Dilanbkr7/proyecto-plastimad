import { useState, type FormEvent } from "react";
import type { Feedback } from "../types/feedback";
import { FEEDBACK_MESSAGE_MAX, FEEDBACK_SUBJECT_MAX } from "../services/product-rules";
import { api, errorMessage, useResource } from "../services/api";
import { Empty, Loading, Notice } from "./Shared";
export function FeedbackPanel({ admin }: { admin: boolean }) {
  const { data, error, loading, refresh } = useResource<{
    feedback: Feedback[];
  }>("feedback");
  const [notice, setNotice] = useState("");
  const [pending, setPending] = useState(false);
  const [subjectLength, setSubjectLength] = useState(0);
  const [messageLength, setMessageLength] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  async function save(event: FormEvent<HTMLFormElement>, id?: string) {
    event.preventDefault();
    setPending(true);
    setNotice("");
    const form = event.currentTarget;
    try {
      await api(
        `feedback${id ? `/${id}` : ""}`,
        id ? "PATCH" : "POST",
        Object.fromEntries(new FormData(form)),
      );
      form.reset();
      setSubjectLength(0);
      setMessageLength(0);
      setSelected(null);
      refresh();
    } catch (e) {
      setNotice(errorMessage(e));
    } finally {
      setPending(false);
    }
  }
  return (
    <>
      {error && <Notice error>{error}</Notice>}
      {notice && <Notice error>{notice}</Notice>}
      {loading && <Loading />}
      {!admin && (
        <section className="p-card">
          <h2>Queremos escucharte</h2>
          <form className="p-form" onSubmit={(e) => save(e)}>
            <div className="p-two">
              <label>
                Tipo
                <select name="kind">
                  <option value="suggestion">Sugerencia</option>
                  <option value="complaint">Queja</option>
                </select>
              </label>
              <label>
                Asunto
                <input
                  name="subject"
                  minLength={3}
                  maxLength={FEEDBACK_SUBJECT_MAX}
                  required
                  onChange={(e) => setSubjectLength(e.target.value.length)}
                />
                <small>
                  {subjectLength}/{FEEDBACK_SUBJECT_MAX} caracteres
                </small>
              </label>
            </div>
            <label>
              Tu mensaje
              <textarea
                name="message"
                minLength={10}
                maxLength={FEEDBACK_MESSAGE_MAX}
                required
                onChange={(e) => setMessageLength(e.target.value.length)}
              />
              <small>
                {messageLength}/{FEEDBACK_MESSAGE_MAX} caracteres (mínimo 10)
              </small>
            </label>
            <button className="p-button" disabled={pending}>
              {pending ? "Enviando…" : "Enviar al equipo"}
            </button>
          </form>
        </section>
      )}
      <div className="p-feedback-list">
        {data?.feedback.map((f) => (
          <article className="p-card" key={f.id}>
            <div className="p-card-heading">
              <span className="p-kicker">
                {f.kind === "complaint" ? "QUEJA" : "SUGERENCIA"}
                {admin ? ` · ${f.customer_name}` : ""}
              </span>
              <span className="p-badge">
                {
                  {
                    open: "Abierta",
                    reviewing: "En revisión",
                    resolved: "Resuelta",
                  }[f.status]
                }
              </span>
            </div>
            <h3>{f.subject}</h3>
            <p className="p-prewrap">{f.message}</p>
            {f.response && (
              <div className="p-response">
                <strong>Respuesta de PLASTIMAD</strong>
                <p>{f.response}</p>
              </div>
            )}
            {admin &&
              f.status !== "resolved" &&
              (selected !== f.id ? (
                <button className="p-link" onClick={() => setSelected(f.id)}>
                  Responder y gestionar ↗
                </button>
              ) : (
                <form className="p-form" onSubmit={(e) => save(e, f.id)}>
                  <label>
                    Respuesta
                    <textarea
                      name="response"
                      defaultValue={f.response}
                      minLength={3}
                      maxLength={3000}
                      required
                    />
                  </label>
                  <label>
                    Estado
                    <select name="status" defaultValue={f.status}>
                      <option value="open">Abierta</option>
                      <option value="reviewing">En revisión</option>
                      <option value="resolved">Resuelta</option>
                    </select>
                  </label>
                  <button className="p-button" disabled={pending}>
                    Guardar respuesta
                  </button>
                </form>
              ))}
          </article>
        ))}
      </div>
      {!loading && !data?.feedback.length && (
        <Empty>
          {admin
            ? "Todavía no hay quejas ni sugerencias de clientes. Aparecerán aquí para que puedas responderlas."
            : "Tus quejas, sugerencias y respuestas aparecerán aquí."}
        </Empty>
      )}
    </>
  );
}

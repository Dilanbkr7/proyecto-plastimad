import type { Product } from "../../types/product";
import { Icon } from "../Icons";
import s from "./LandingFeatures.module.css";

/**
 * Asesoría, "Te escuchamos" y preguntas frecuentes de la portada.
 * La personalización con IA (módulo 8) y el formulario de quejas y sugerencias
 * (módulo 6) se agregan aquí cuando se construyan esos módulos.
 */
export function LandingServices(props: { product: Product }) {
  return (
    <>
      <section className={s.serviceGrid}>
        <article id="asesoria">
          <span className={s.kicker}>ATENCIÓN COMERCIAL</span>
          <h2>
            Tu idea merece
            <br />
            <em>una conversación.</em>
          </h2>
          <p>
            Consulta las medidas, el precio y las opciones de entrega. Nuestro equipo te acompaña desde tu primera
            solicitud.
          </p>
          <a href="#coleccion" className={s.button}>
            Explorar macetas <Icon />
          </a>
        </article>
        <article id="te-escuchamos">
          <span className={s.kicker}>QUEJAS Y SUGERENCIAS</span>
          <h2>
            Te escuchamos.
            <br />
            <em>Así seguimos creciendo.</em>
          </h2>
          <p>Comparte tu experiencia y consulta la respuesta del equipo en tu cuenta.</p>
        </article>
      </section>
      <section className={s.faq}>
        <span className={s.kicker}>ANTES DE DAR EL SIGUIENTE PASO</span>
        <h2>Preguntas frecuentes</h2>
        {[
          [
            "¿Cómo consulto el precio?",
            "El precio publicado es referencial. Si aparece ‘Precio a consultar’, aún debe confirmarlo el equipo. El asistente y el formulario de asesoría te ayudan a continuar.",
          ],
          [
            "¿Qué colores puedo elegir?",
            props.product.colors.join(", ") +
              ". La selección visual no garantiza existencias; confírmalas al solicitar tu propuesta.",
          ],
          [
            "¿Puedo dar seguimiento a mi solicitud?",
            "Al continuar con Comprar ahora se vincula la solicitud a tu cuenta. Después puedes consultar sus estados y respuestas en Mis solicitudes.",
          ],
          [
            "¿La imagen permite conocer las medidas exactas?",
            "No. La personalización será una propuesta visual a partir de tu foto y de productos reales. La generación de imágenes está pendiente de conexión; las dimensiones y condiciones se confirman con el equipo.",
          ],
        ].map(([q, a]) => (
          <details key={q}>
            <summary>
              {q}
              <span>+</span>
            </summary>
            <p>{a}</p>
          </details>
        ))}
      </section>
    </>
  );
}

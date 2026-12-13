import { useEffect, useRef } from "react";
import { ease, scrollProgress, setStyle } from "../../services/motion";
import { FillImage } from "../FillImage";
import s from "./LandingFeatures.module.css";

/** Posición del elemento en la página (no en la ventana). */
const pageTop = (el: HTMLElement) => el.getBoundingClientRect().top + window.scrollY;

export function ProductStory() {
  const root = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const media = window.matchMedia("(min-width: 761px) and (prefers-reduced-motion: no-preference)");
    const image = el.querySelector<HTMLElement>("[data-story-image]");
    const copies = [...el.querySelectorAll<HTMLElement>("[data-story-copy]")];
    let frame = 0;
    // La foto se acerca y sube mientras la sección cruza la pantalla; cada texto
    // pasa de tenue a visible entre el 85 % y el 45 % de la altura de la ventana.
    const draw = () => {
      frame = 0;
      const h = window.innerHeight;
      const top = pageTop(el);
      const p = scrollProgress(top - h, top + el.offsetHeight);
      setStyle(image, { y: 12 - 24 * p, scale: 1.04 + 0.11 * p });
      copies.forEach((copy) => {
        const start = pageTop(copy);
        const t = ease.power1Out(scrollProgress(start - 0.85 * h, start - 0.45 * h));
        setStyle(copy, { opacity: 0.35 + 0.65 * t, y: 20 - 20 * t });
      });
    };
    const request = () => {
      if (!frame) frame = requestAnimationFrame(draw);
    };
    const clear = () => [image, ...copies].forEach((node) => node?.removeAttribute("style"));
    const apply = () => {
      window.removeEventListener("scroll", request);
      window.removeEventListener("resize", request);
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      if (!media.matches) return clear();
      window.addEventListener("scroll", request, { passive: true });
      window.addEventListener("resize", request);
      draw();
    };
    apply();
    media.addEventListener("change", apply);
    return () => {
      media.removeEventListener("change", apply);
      window.removeEventListener("scroll", request);
      window.removeEventListener("resize", request);
      if (frame) cancelAnimationFrame(frame);
      clear();
    };
  }, []);
  return (
    <section ref={root} className={s.story} id="nuestra-historia">
      <div className={s.storyImage}>
        <FillImage
          data-story-image
          src="/images/coleccion/facetada.webp"
          alt="Maceta Facetada de la colección PLASTIMAD"
        />
        <span>PLASTIMAD / DISEÑO CON CARÁCTER</span>
      </div>
      <div className={s.storyText}>
        <article data-story-copy>
          <span className={s.kicker}>01 / EL ORIGEN</span>
          <h2>
            Una nueva historia
            <br />
            <em>para el plástico.</em>
          </h2>
          <p>
            PLASTIMAD desarrolla soluciones con plástico reciclado para integrar diseño y naturaleza en espacios
            residenciales, comerciales y urbanos.
          </p>
        </article>
        <article data-story-copy>
          <span className={s.kicker}>02 / EL DISEÑO</span>
          <h2>
            Una forma de
            <br />
            <em>mirar diferente.</em>
          </h2>
          <p>
            Las seis formas del catálogo exploran curvas, líneas y superficies con textura. Encuentra la silueta
            que acompaña tu proyecto.
          </p>
        </article>
        <article data-story-copy>
          <span className={s.kicker}>03 / TU PERSPECTIVA</span>
          <h2>
            Explora una
            <br />
            <em>nueva dimensión.</em>
          </h2>
          <p>
            Explora Cónica, Semiesférica y Facetada en el recorrido del hero. En la colección encontrarás los seis
            modelos y sus fichas.
          </p>
          <a className={s.textLink} href="#coleccion">
            Explorar las seis macetas ↗
          </a>
          <small>
            Fotografías de los productos del catálogo. Consulta colores y características en cada ficha.
          </small>
        </article>
      </div>
    </section>
  );
}

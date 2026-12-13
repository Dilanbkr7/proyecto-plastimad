import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { FillImage } from "../FillImage";
import { cubicBezier, ease, setStyle, tween, type Ease, type Tween } from "../../services/motion";
import styles from "./RecycledBinHero.module.css";

const source =
  "https://www.wwf.org.ec/?389213/Ecuador-lidera-una-historica-hoja-de-ruta-para-reducir-la-contaminacion--por-plasticos";
const chapters = ["El origen", "El problema", "La transformación"];

/** Curvas del movimiento del basurero (iguales a las del diseño original). */
const videoEase = cubicBezier(0.43, -0.01, 0.14, 1);
const finalEase = cubicBezier(0.41, -0.01, 0.14, 1);
const power3Out: Ease = (t) => 1 - (1 - t) ** 4;

/** Un tramo de la línea de tiempo: anima una propiedad entre start y start + duration. */
type Step = { start: number; duration: number; to: () => number; curve: Ease };
type Track = { initial: () => number; steps: Step[]; apply: (value: number) => void };

/** Valor de una propiedad en el tiempo t: cada tramo parte del valor que dejó el anterior. */
function valueAt(track: Track, t: number) {
  let value = track.initial();
  for (const step of track.steps) {
    if (t <= step.start) break;
    const from = value;
    const local = Math.min(1, (t - step.start) / step.duration);
    value = from + (step.to() - from) * step.curve(local);
  }
  return value;
}

export function RecycledBinHero() {
  const root = useRef<HTMLElement>(null);
  const [active, setActive] = useState(0);
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    document.title = "PLASTIMAD — El plástico merece otra historia";
  }, []);

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const mobileQuery = window.matchMedia("(max-width: 700px)");
    const reduceQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    let stop = () => {};

    const setup = () => {
      stop();
      const mobile = mobileQuery.matches;
      const reduce = reduceQuery.matches;
      setReduced(reduce);
      if (reduce) return;
      const copies = [...el.querySelectorAll<HTMLElement>("[data-copy]")];
      const product = el.querySelector<HTMLElement>("[data-product]");
      const background = el.querySelector<HTMLElement>("[data-background]");
      const blur = el.querySelector<HTMLElement>("[data-blur]");
      const shade = el.querySelector<HTMLElement>("[data-shade]");
      const progress = el.querySelector<HTMLElement>("[data-progress]");
      const hint = el.querySelector<HTMLElement>("[data-hint]");
      if (!product || !background || copies.length < 3) return;
      const stage = product.offsetParent as HTMLElement | null;
      const W = () => stage?.clientWidth || window.innerWidth;
      const H = () => stage?.clientHeight || window.innerHeight;
      const vw = (n: number) => (window.innerWidth * n) / 100;
      const svh = (n: number) => (window.innerHeight * n) / 100;
      const mobileTop = (index: number) =>
        Math.max(window.innerHeight * 0.45, copies[index].offsetTop + copies[index].offsetHeight + 24);
      const mobileSize = (index: number) =>
        Math.max(
          120,
          Math.min(window.innerWidth * 0.78, window.innerHeight * 0.43, window.innerHeight - mobileTop(index) - 72),
        );
      const step = (start: number, duration: number, to: () => number, curve: Ease = ease.power1Out): Step => ({
        start,
        duration,
        to,
        curve,
      });

      // Copia de la línea de tiempo original (duración total 3): cada texto entra y sale,
      // el basurero sube y crece hacia la derecha, el fondo baja y se difumina.
      const copyTracks = (index: number, steps: { y: Step[]; alpha: Step[] }) => {
        const y0 = index === 0 ? 0 : 90;
        const a0 = index === 0 ? 1 : 0;
        const state = { y: y0, alpha: a0 };
        const draw = () => setStyle(copies[index], { autoAlpha: state.alpha, y: state.y });
        return [
          { initial: () => y0, steps: steps.y, apply: (v: number) => ((state.y = v), draw()) },
          { initial: () => a0, steps: steps.alpha, apply: (v: number) => ((state.alpha = v), draw()) },
        ] as Track[];
      };
      const productState = { top: 0, left: 0, width: 0 };
      const drawProduct = () => {
        product.style.top = `${productState.top}px`;
        product.style.left = `${productState.left}px`;
        product.style.width = `${productState.width}px`;
        product.style.transform = "translate(-50%, 0%)";
      };
      const tracks: Track[] = [
        {
          initial: () => 0,
          steps: [step(0, 3, () => window.innerHeight * (mobile ? 0.3 : 0.44), ease.none)],
          apply: (v) => setStyle(background, { y: v }),
        },
        { initial: () => 0, steps: [step(0, 3, () => 1, ease.none)], apply: (v) => setStyle(progress, { scaleX: v }) },
        { initial: () => 1, steps: [step(0.1, 0.2, () => 0)], apply: (v) => setStyle(hint, { autoAlpha: v }) },
        ...copyTracks(0, {
          y: [step(0.25, 0.55, () => (mobile ? -220 : -360), ease.power2InOut)],
          alpha: [step(0.25, 0.55, () => 0, ease.power2InOut)],
        }),
        {
          initial: () => H() * (mobile ? 0.72 : 0.75),
          steps: [
            step(0.25, 0.9, () => (mobile ? mobileTop(1) : H() * 0.16), videoEase),
            step(1.7, 0.85, () => (mobile ? mobileTop(2) : H() * 0.12), finalEase),
          ],
          apply: (v) => ((productState.top = v), drawProduct()),
        },
        {
          initial: () => W() * 0.5,
          steps: [
            step(0.25, 0.9, () => W() * (mobile ? 0.5 : 0.68), videoEase),
            step(1.7, 0.85, () => W() * (mobile ? 0.5 : 0.77), finalEase),
          ],
          apply: (v) => ((productState.left = v), drawProduct()),
        },
        {
          initial: () => (mobile ? vw(74) : Math.min(vw(43), svh(62))),
          steps: [
            step(0.25, 0.9, () => (mobile ? mobileSize(1) : Math.min(vw(48), svh(75))), videoEase),
            step(1.7, 0.85, () => (mobile ? mobileSize(2) : Math.min(vw(51), svh(83))), finalEase),
          ],
          apply: (v) => ((productState.width = v), drawProduct()),
        },
        { initial: () => 0, steps: [step(0.4, 0.6, () => 1)], apply: (v) => setStyle(shade, { opacity: v }) },
        ...copyTracks(1, {
          y: [step(0.8, 0.5, () => 0), step(1.7, 0.4, () => -150)],
          alpha: [step(0.8, 0.5, () => 1), step(1.7, 0.4, () => 0)],
        }),
        {
          initial: () => 0,
          steps: [step(0.8, 0.7, () => 0.65), step(1.9, 0.6, () => 1)],
          apply: (v) => setStyle(blur, { opacity: v }),
        },
        ...copyTracks(2, { y: [step(2.0, 0.55, () => 0)], alpha: [step(2.0, 0.55, () => 1)] }),
      ];

      let last = -1;
      let shown = 0;
      let smoothing: Tween | null = null;
      const render = (p: number) => {
        shown = p;
        const time = p * 3;
        tracks.forEach((track) => track.apply(valueAt(track, time)));
        const next = p < 0.31 ? 0 : p < 0.68 ? 1 : 2;
        if (next !== last) {
          last = next;
          setActive(next);
        }
      };
      // Avance del scroll entre "arriba con arriba" y "abajo con abajo" de la sección.
      const target = () => {
        const travel = el.offsetHeight - window.innerHeight;
        return travel > 0 ? Math.max(0, Math.min(1, -el.getBoundingClientRect().top / travel)) : 0;
      };
      // El dibujo alcanza al scroll en 0,45 s, como un arrastre suave.
      const onScroll = () => {
        smoothing?.kill();
        smoothing = tween(shown, target(), 0.45, power3Out, render);
      };
      const onResize = () => {
        smoothing?.kill();
        render(target());
      };
      render(target());
      window.addEventListener("scroll", onScroll, { passive: true });
      window.addEventListener("resize", onResize);
      stop = () => {
        smoothing?.kill();
        window.removeEventListener("scroll", onScroll);
        window.removeEventListener("resize", onResize);
        [...copies, product, background, blur, shade, progress, hint].forEach((node) => node?.removeAttribute("style"));
        stop = () => {};
      };
    };

    setup();
    mobileQuery.addEventListener("change", setup);
    reduceQuery.addEventListener("change", setup);
    return () => {
      mobileQuery.removeEventListener("change", setup);
      reduceQuery.removeEventListener("change", setup);
      stop();
    };
  }, []);

  return (
    <main ref={root} className={styles.hero} data-stage={active} id="origen">
      <a className="skip-link" href="#producto">
        Saltar al producto
      </a>
      <div className={styles.viewport}>
        <div className={styles.background} data-background aria-hidden="true">
          <FillImage src="/images/hero-bosque.webp" alt="" preload className={styles.landscape} />
          <div className={styles.blur} data-blur>
            <FillImage src="/images/hero-bosque.webp" alt="" className={styles.landscape} />
          </div>
        </div>
        <div className={styles.baseShade} aria-hidden="true" />
        <div className={styles.readingShade} data-shade aria-hidden="true" />
        <header className={styles.header}>
          <Link className={styles.brand} to="/" aria-label="PLASTIMAD, inicio">
            PLASTIMAD<span>OTRA VIDA PARA EL PLÁSTICO</span>
          </Link>
          <nav aria-label="Navegación principal">
            <Link to="/catalogo">La colección ↗</Link>
            <Link to="/acceso">Mi cuenta</Link>
          </nav>
        </header>
        <div className={styles.product} data-product aria-hidden="true">
          <img src="/images/hero-basurero.webp" alt="" width={1254} height={1254} fetchPriority="high" />
        </div>
        <div className={styles.copies}>
          <section
            className={`${styles.copy} ${styles.intro}`}
            data-copy
            aria-hidden={!reduced && active !== 0}
            inert={!reduced && active !== 0}
            aria-labelledby="bin-title"
          >
            <p className={styles.eyebrow}>UN MATERIAL. OTRA HISTORIA.</p>
            <h1 id="bin-title">
              El plástico merece
              <br />
              <em>otra historia.</em>
            </h1>
            <p className={styles.description}>
              Basureros hechos con plástico reciclado.
              <br />
              Una segunda vida para el material.
            </p>
            <img
              className={styles.staticProduct}
              src="/images/hero-basurero.webp"
              alt="Basurero gris de plástico reciclado con abertura circular"
              width={1254}
              height={1254}
              loading="lazy"
            />
          </section>
          <section
            className={`${styles.copy} ${styles.problem}`}
            data-copy
            aria-hidden={!reduced && active !== 1}
            inert={!reduced && active !== 1}
            aria-labelledby="bin-problem"
          >
            <p className={styles.eyebrow}>02 / ECUADOR · EL DESAFÍO</p>
            <h2 id="bin-problem">
              <span>627.000</span>
              <br />
              toneladas.
            </h2>
            <p className={styles.description}>Residuos plásticos municipales generados en Ecuador en 2022.</p>
            <p className={styles.stat}>
              Solo el <strong>7,7 %</strong> se recicló.
            </p>
            <a className={styles.source} href={source} target="_blank" rel="noreferrer">
              WWF Ecuador · Publicado en 2024 · Datos de 2022 ↗
            </a>
            <img
              className={styles.staticProduct}
              src="/images/hero-basurero.webp"
              alt="Basurero de plástico reciclado"
              width={1254}
              height={1254}
              loading="lazy"
            />
          </section>
          <section
            id="hero-final"
            className={`${styles.copy} ${styles.final}`}
            data-copy
            aria-hidden={!reduced && active !== 2}
            inert={!reduced && active !== 2}
            aria-labelledby="bin-final"
          >
            <p className={styles.eyebrow}>03 / DEL MATERIAL AL OBJETO</p>
            <h2 id="bin-final">
              El cambio
              <br />
              <em>toma forma.</em>
            </h2>
            <p className={styles.description}>
              Plástico reciclado convertido en un basurero. Una nueva función para el material. Un nuevo objeto
              para tu espacio.
            </p>
            <Link className={styles.contact} to="/catalogo">
              Explora el catálogo <span>↗</span>
            </Link>
            <img
              className={styles.staticProduct}
              src="/images/hero-basurero.webp"
              alt="Detalle del basurero gris reciclado"
              width={1254}
              height={1254}
              loading="lazy"
            />
          </section>
        </div>
        <div className={styles.scrollHint} data-hint aria-hidden="true">
          <span />
          DESLIZA PARA DESCUBRIR
        </div>
        <footer className={styles.footer}>
          <span>{chapters[active]}</span>
          <span>
            0{active + 1} <i>/ 03</i>
          </span>
          <div className={styles.track}>
            <div data-progress />
          </div>
        </footer>
      </div>
      <div className={styles.endAnchor} id="producto" aria-hidden="true" />
    </main>
  );
}

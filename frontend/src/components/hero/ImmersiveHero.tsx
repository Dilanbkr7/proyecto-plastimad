import {
  Component,
  lazy,
  Suspense,
  type CSSProperties,
  type ReactNode,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { FillImage } from "../FillImage";
import { ease, onEveryFrame, scrollWindowTo, setStyle, type Tween } from "../../services/motion";
import {
  chapterProgress,
  heroChapters,
  heroSettings,
  heroScrollProgress,
  heroStageInset,
  type HeroMotion,
} from "./hero-content";
import s from "./ImmersiveHero.module.css";
import { useHeroSceneScroll } from "./useHeroSceneScroll";

// La escena 3D y los rayos se cargan aparte para no frenar la primera pintura.
const HeroScene = lazy(() => import("./HeroScene"));
const SideRays = lazy(() => import("./SideRays"));

class SceneBoundary extends Component<
  { children: ReactNode; onFailure: () => void },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    this.props.onFailure();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

/** Milisegundos sin scroll antes de acomodar la escena más cercana. */
const SNAP_DELAY_MS = 80;

export function ImmersiveHero() {
  const root = useRef<HTMLElement>(null);
  const scene = useRef<HeroMotion>({ progress: 0, pointerX: 0, pointerY: 0, energy: 0 });
  const [active, setActive] = useState(0);
  const [visible, setVisible] = useState(false);
  const [ready, setReady] = useState(false);
  const [reduced, setReduced] = useState(false);
  const [supported, setSupported] = useState(false);
  const goToChapter = useHeroSceneScroll(root, reduced);
  const sceneReady = useCallback(() => setReady(true), []);
  const sceneFailed = useCallback(() => {
    setReady(false);
    setSupported(false);
  }, []);

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const preference = () => setReduced(media.matches);
    preference();
    media.addEventListener("change", preference);
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl2");
    setSupported(Boolean(gl));
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
    let intersects = false;
    const visibility = () => setVisible(intersects && !document.hidden);
    const observer = new IntersectionObserver(([entry]) => {
      intersects = entry.isIntersecting;
      visibility();
    });
    observer.observe(el);
    document.addEventListener("visibilitychange", visibility);
    return () => {
      observer.disconnect();
      media.removeEventListener("change", preference);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, []);

  useEffect(() => {
    const el = root.current;
    const stage = el?.querySelector<HTMLElement>("[data-hero-stage]");
    if (!el || !stage) return;
    const copies = el.querySelectorAll<HTMLElement>("[data-hero-copy]");
    const landscape = el.querySelector<HTMLElement>("[data-landscape]");
    const line = el.querySelector<HTMLElement>("[data-hero-progress]");
    let disposed = false;
    const instant = reduced;
    // El scroll fija el objetivo; un suavizado que no depende de los FPS lleva la
    // escena hacia él, así un paso rápido de la rueda se ve como un fundido.
    const target = { scroll: 0, chapter: 0 };
    const shown = { scroll: 0, chapter: 0 };
    let settled = false;
    let current = -1;
    const draw = () => {
      const progress = shown.chapter;
      const index = Math.round(progress);
      scene.current.progress = instant ? index : progress;
      if (index !== current) {
        current = index;
        setActive(index);
      }
      copies.forEach((copy, i) => {
        const distance = i - progress;
        const blur = Math.min(8, Math.abs(distance) * 7);
        setStyle(copy, {
          autoAlpha: instant ? Number(i === index) : Math.max(0, 1 - Math.abs(distance) * 1.8),
          y: instant ? 0 : distance * 65,
          filter: instant || blur < 0.05 ? "none" : `blur(${blur}px)`,
        });
      });
      setStyle(line, { scaleX: shown.scroll });
      setStyle(landscape, {
        yPercent: instant ? 0 : shown.scroll * -5,
        scale: instant ? 1.08 : 1.08 + shown.scroll * 0.12,
      });
    };
    const sync = () => {
      if (disposed) return;
      target.scroll = heroScrollProgress(
        el.getBoundingClientRect().top,
        el.offsetHeight,
        stage.offsetHeight,
        heroStageInset(stage),
      );
      target.chapter = chapterProgress(target.scroll);
      if (instant || !settled) {
        settled = true;
        Object.assign(shown, target);
        draw();
      }
    };
    const stopEasing = onEveryFrame((deltaMs) => {
      if (disposed || instant) return;
      const chapterGap = target.chapter - shown.chapter;
      const scrollGap = target.scroll - shown.scroll;
      if (chapterGap === 0 && scrollGap === 0) return;
      if (Math.abs(chapterGap) < 0.001 && Math.abs(scrollGap) < 0.001) Object.assign(shown, target);
      else {
        const step = 1 - Math.exp((-heroSettings.transitionResponse * Math.min(deltaMs, 64)) / 1000);
        shown.chapter += chapterGap * step;
        shown.scroll += scrollGap * step;
      }
      draw();
    });

    // Al soltar el scroll dentro del hero, se acomoda en la escena más cercana.
    const stops = [...heroSettings.sceneStops, 1];
    let snapTimer = 0;
    let snapping: Tween | null = null;
    let touching = false;
    const snap = () => {
      if (disposed || touching) return;
      const inset = heroStageInset(stage);
      const start = el.getBoundingClientRect().top + window.scrollY - inset;
      const travel = el.offsetHeight - stage.offsetHeight;
      if (travel <= 0) return;
      const progress = (window.scrollY - start) / travel;
      // Pasada la última escena el scroll queda libre: así no se frena al bajar a la colección.
      if (progress <= 0 || progress >= heroSettings.sceneStops.at(-1)!) return;
      const nearest = stops.reduce((a, b) => (Math.abs(b - progress) < Math.abs(a - progress) ? b : a));
      if (Math.abs(nearest - progress) * travel < 1) return;
      snapping?.kill();
      snapping = scrollWindowTo(start + travel * nearest, reduced ? 0 : 0.1, ease.power1Out);
    };
    const onScroll = () => {
      sync();
      window.clearTimeout(snapTimer);
      if (!snapping?.isActive()) snapTimer = window.setTimeout(snap, SNAP_DELAY_MS);
    };
    const touchStart = () => {
      touching = true;
    };
    const touchEnd = () => {
      touching = false;
      window.clearTimeout(snapTimer);
      snapTimer = window.setTimeout(snap, SNAP_DELAY_MS);
    };
    const refresh = () => {
      if (!disposed) sync();
    };
    const resume = () => {
      if (!document.hidden) refresh();
    };
    // El scroll nativo manda también al volver con un ancla, al cambiar de pestaña o recargar.
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", refresh);
    window.addEventListener("pageshow", refresh);
    window.addEventListener("load", refresh);
    window.addEventListener("touchstart", touchStart, { passive: true });
    window.addEventListener("touchend", touchEnd, { passive: true });
    window.addEventListener("touchcancel", touchEnd, { passive: true });
    document.addEventListener("visibilitychange", resume);
    const frame = requestAnimationFrame(refresh);
    void document.fonts?.ready.then(refresh);
    sync();
    return () => {
      disposed = true;
      stopEasing();
      snapping?.kill();
      window.clearTimeout(snapTimer);
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", refresh);
      window.removeEventListener("pageshow", refresh);
      window.removeEventListener("load", refresh);
      window.removeEventListener("touchstart", touchStart);
      window.removeEventListener("touchend", touchEnd);
      window.removeEventListener("touchcancel", touchEnd);
      document.removeEventListener("visibilitychange", resume);
      [...copies, line, landscape].forEach((node) => node?.removeAttribute("style"));
    };
  }, [reduced]);

  return (
    <section
      ref={root}
      className={s.hero}
      aria-label="La colección PLASTIMAD, una nueva vida"
      style={
        {
          "--hero-height": heroSettings.scrollHeight,
          "--accent": heroChapters[active].accent,
          "--landscape-brightness": heroSettings.landscapeBrightness,
        } as CSSProperties
      }
    >
      <div
        className={s.stage}
        data-hero-stage
        onPointerMove={(event) => {
          if (reduced || event.pointerType !== "mouse") return;
          const rect = event.currentTarget.getBoundingClientRect();
          scene.current.pointerX = ((event.clientX - rect.left) / rect.width - 0.5) * 2;
          scene.current.pointerY = -((event.clientY - rect.top) / rect.height - 0.5) * 2;
        }}
        onPointerLeave={() => {
          scene.current.pointerX = 0;
          scene.current.pointerY = 0;
        }}
      >
        <div className={s.landscape} data-landscape>
          <FillImage src={heroSettings.landscape} preload alt="" />
        </div>
        <div className={s.shade} />
        <div className={s.focusVeil} aria-hidden="true" />
        <div className={s.sideLighting} aria-hidden="true">
          <Suspense fallback={null}>
            <SideRays
              {...heroSettings.sideRays}
              origin="top-right"
              speed={reduced || !visible ? 0 : heroSettings.sideRays.speed}
              followMouse={!reduced}
              mouseInfluence={0.12}
              falloff={1.4}
              glow={0.65}
              saturation={0.65}
              intro={false}
              maxDevicePixelRatio={1.25}
              style={{}}
            />
          </Suspense>
        </div>
        <div className={s.productStage} aria-label={`Maceta ${heroChapters[active].name}`}>
          <div
            className={s.productFallback}
            style={{ opacity: ready && supported && !reduced ? 0 : 1 }}
            aria-hidden="true"
          >
            <svg width="0" height="0" aria-hidden="true">
              <defs>
                <filter id="hero-product-cutout" colorInterpolationFilters="sRGB">
                  <feColorMatrix
                    type="matrix"
                    values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  -0.333 -0.333 -0.333 0 1"
                  />
                </filter>
              </defs>
            </svg>
            <FillImage src={heroChapters[active].image} alt="" preload />
          </div>
          {supported && !reduced && (
            <div className={s.canvas} aria-hidden="true">
              <SceneBoundary onFailure={sceneFailed}>
                <Suspense fallback={null}>
                  <HeroScene
                    scene={scene}
                    active={visible}
                    chapter={active}
                    onReady={sceneReady}
                    onFailure={sceneFailed}
                  />
                </Suspense>
              </SceneBoundary>
            </div>
          )}
        </div>
        <div className={s.topline}>
          <span>PLASTIMAD / OBJETOS CON OTRA VIDA</span>
          <a href="#coleccion">Saltar a la colección ↗</a>
        </div>
        <div className={s.copyArea}>
          {heroChapters.map((chapter, index) => (
            <article
              key={chapter.id}
              data-hero-copy
              className={s.copy}
              aria-hidden={active !== index}
              inert={active !== index}
            >
              <p className={s.eyebrow}>{chapter.eyebrow}</p>
              <h2 aria-label={chapter.title.join(" ")}>
                {chapter.title.map((line, j) => (
                  <span key={line} className={j === 1 ? s.accentLine : s.titleLine} aria-hidden="true">
                    {line.split(" ").map((word) => (
                      <span
                        key={word}
                        className={s.interactiveWord}
                        style={{ "--word-glow": chapter.accent } as CSSProperties}
                        onMouseEnter={() => {
                          if (!reduced) scene.current.energy = 1;
                        }}
                        onMouseLeave={() => {
                          scene.current.energy = 0;
                        }}
                      >
                        {word}{" "}
                      </span>
                    ))}
                  </span>
                ))}
              </h2>
              <p className={s.description}>{chapter.description}</p>
              <a className={s.cta} href="#coleccion">
                Descubre la colección <span>↗</span>
              </a>
            </article>
          ))}
        </div>
        <div className={s.productLabel} aria-live="polite">
          <span className={s.labelDot} />
          {heroChapters[active].name}
          <small>{heroChapters[active].detail}</small>
        </div>
        <div className={s.bottomline}>
          <span className={s.scrollHint}>
            SCROLL PARA DESCUBRIR <span>↓</span>
          </span>
          <nav className={s.chapters} aria-label="Escenas de la colección">
            {heroChapters.map((chapter, i) => (
              <button
                key={chapter.id}
                onClick={() => goToChapter(i)}
                aria-label={`Ver maceta ${chapter.name}`}
                aria-current={active === i ? "step" : undefined}
              >
                <span>0{i + 1}</span>
                <span>{chapter.name}</span>
              </button>
            ))}
          </nav>
        </div>
        <div className={s.progress}>
          <span data-hero-progress />
        </div>
      </div>
    </section>
  );
}

import { useEffect } from "react";
import { Link, useLocation } from "react-router-dom";
import { ImmersiveHero } from "../components/hero/ImmersiveHero";
import { BrandMark, Icon } from "../components/Icons";
import { LandingServices } from "../components/storefront/LandingServices";
import { VirtualAssistant } from "../components/storefront/VirtualAssistant";
import { PlanterCollection } from "../components/storefront/PlanterCollection";
import { ProductStory } from "../components/storefront/ProductStory";
import { useCart } from "../components/storefront/useCart";
import s from "../components/storefront/PlanterShop.module.css";
import { ThemeToggle } from "../components/ThemeToggle";
import { useResource } from "../services/api";
import { brochurePlanter } from "../services/catalog";
import { accountPath, useSession } from "../services/session";
import type { Product } from "../types/product";

/** Portada de la tienda (/): hero con scroll, colección, historia y servicios. */
export function ShopPage() {
  const cart = useCart();
  const user = useSession();
  const storefront = useResource<{ product: Product; published: boolean }>("storefront");
  const product = storefront.data?.product || brochurePlanter;
  const { hash } = useLocation();

  useEffect(() => {
    document.title = "Macetas de madera plástica | PLASTIMAD";
  }, []);
  // Al llegar con un ancla (por ejemplo /#coleccion) se baja a esa sección.
  useEffect(() => {
    if (!hash) return;
    const frame = requestAnimationFrame(() =>
      document.getElementById(decodeURIComponent(hash.slice(1)))?.scrollIntoView(),
    );
    return () => cancelAnimationFrame(frame);
  }, [hash]);

  return (
    <div className={s.shop}>
      <div className={s.announcement}>
        OTRA VIDA PARA TU ESPACIO. UNA FORMA DE HACERLO TUYO. <Icon name="leaf" />
      </div>
      <header className={s.header}>
        <Link to="/" className={s.brand}>
          <BrandMark />
          <span>
            PLASTIMAD<small>DISEÑO CONSCIENTE</small>
          </span>
        </Link>
        <nav aria-label="Navegación principal">
          <a href="#coleccion">La colección</a>
          <a href="#nuestra-historia">Nuestra historia</a>
          <a href="#analiza">Personaliza tu espacio</a>
          <a href="#asesoria">Asesoría</a>
        </nav>
        <Link to="/carrito" className={s.account} aria-label={`Ver carrito, ${cart.count} unidades`}>
          Carrito ({cart.count})
        </Link>
        {user ? (
          <Link to={accountPath(user)} className={s.account} aria-label={`Mi cuenta, ${user.name}`}>
            Mi cuenta <span>↗</span>
          </Link>
        ) : (
          <Link to="/acceso" className={s.account}>
            Iniciar sesión <span>↗</span>
          </Link>
        )}
        <ThemeToggle />
      </header>
      <ImmersiveHero />
      <main className={s.main}>
        <PlanterCollection />
        <ProductStory />
        <LandingServices product={product} />
      </main>
      <footer className={s.footer}>
        <span>
          PLASTIMAD<small>UNA NUEVA VIDA, POR NATURALEZA.</small>
        </span>
        <p>Espacios que florecen con tu estilo.</p>
        <a href="#">Volver arriba ↑</a>
      </footer>

      <VirtualAssistant />
    </div>
  );
}

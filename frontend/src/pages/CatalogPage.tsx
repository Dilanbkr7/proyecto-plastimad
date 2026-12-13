import { useEffect } from "react";
import { Link } from "react-router-dom";
import { CatalogPanel } from "../components/CatalogPanel";
import { BrandMark } from "../components/Icons";
import { SectionTitle } from "../components/Shared";
import { ThemeToggle } from "../components/ThemeToggle";

/** Catálogo público (/catalogo): todas las macetas activas con enlace a su ficha. */
export function CatalogPage() {
  useEffect(() => {
    document.title = "Catálogo | PLASTIMAD";
  }, []);
  return (
    <div className="p-public">
      <header>
        <Link to="/" className="brand">
          <BrandMark />
          <span>
            PLASTIMAD<small>DISEÑO CONSCIENTE</small>
          </span>
        </Link>
        <nav>
          <Link to="/">Experiencia 3D</Link>
          <Link to="/acceso" className="p-button">
            Mi cuenta ↗
          </Link>
          <ThemeToggle />
        </nav>
      </header>
      <main>
        <SectionTitle
          eyebrow="LA COLECCIÓN"
          title="Diseño que encuentra su lugar."
          description="Materiales que vuelven a vivir. Productos para transformar tus espacios."
        />
        <CatalogPanel />
      </main>
    </div>
  );
}

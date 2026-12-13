import { Navigate, Route, Routes } from "react-router-dom";
import { AuthPage } from "./pages/AuthPage";
import { CartPage } from "./pages/CartPage";
import { CatalogPage } from "./pages/CatalogPage";
import { ExperiencePage } from "./pages/ExperiencePage";
import { PanelPage } from "./pages/PanelPage";
import { ShopPage } from "./pages/ShopPage";

export function App() {
  return (
    <Routes>
      <Route path="/" element={<ShopPage />} />
      <Route path="/catalogo" element={<CatalogPage />} />
      <Route path="/experiencia" element={<ExperiencePage />} />
      {/* /macetas-3d era un acceso directo a la colección. */}
      <Route path="/macetas-3d" element={<Navigate to="/#coleccion" replace />} />
      <Route path="/carrito" element={<CartPage />} />
      <Route path="/acceso" element={<AuthPage mode="login" />} />
      <Route path="/registro" element={<AuthPage mode="register" />} />
      <Route path="/recuperar" element={<AuthPage mode="forgot" />} />
      <Route path="/restablecer" element={<AuthPage mode="reset" />} />
      <Route path="/panel" element={<PanelPage area="panel" />} />
      <Route path="/admin" element={<PanelPage area="admin" />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

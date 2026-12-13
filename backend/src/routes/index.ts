import { Router } from "express";
import { authRoutes } from "./auth.routes.js";
import { checkoutRoutes } from "./checkout.routes.js";
import { productsRoutes } from "./products.routes.js";
import { requestsRoutes } from "./requests.routes.js";
import { storefrontRoutes } from "./storefront.routes.js";
import { usersRoutes } from "./users.routes.js";

export const apiRoutes = Router();

apiRoutes.use("/auth", authRoutes);
apiRoutes.use("/users", usersRoutes);
apiRoutes.use("/products", productsRoutes);
apiRoutes.use("/storefront", storefrontRoutes);
apiRoutes.use("/checkout", checkoutRoutes);
apiRoutes.use("/requests", requestsRoutes);

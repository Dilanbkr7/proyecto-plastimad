import { Router } from "express";
import { UsersController } from "../controllers/users.controller.js";
import { requireUser } from "../middlewares/auth.middleware.js";

export const usersRoutes = Router();

// Solo el administrador gestiona las cuentas.
usersRoutes.use(requireUser("administrator"));
usersRoutes.get("/", UsersController.list);
usersRoutes.patch("/:id", UsersController.update);

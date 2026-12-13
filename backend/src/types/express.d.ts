import type { User } from "./user.js";

declare global {
  namespace Express {
    interface Request {
      /** Usuario de la sesión actual, si la hay. */
      user?: User | null;
    }
  }
}

export {};

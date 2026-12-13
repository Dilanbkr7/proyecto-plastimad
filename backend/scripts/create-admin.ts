/**
 * Crea la cuenta de administrador con ADMIN_EMAIL, ADMIN_NAME y ADMIN_PASSWORD
 * del archivo .env. El registro público nunca crea administradores.
 * Uso: npm run admin:create
 */
import { closePool } from "../src/config/db.js";
import { UserModel } from "../src/models/user.model.js";
import { AuthService } from "../src/services/auth.service.js";
import { parseRegistration } from "../src/utils/validation.js";

try {
  const input = parseRegistration({
    name: process.env.ADMIN_NAME || "Administrador PLASTIMAD",
    email: process.env.ADMIN_EMAIL,
    password: process.env.ADMIN_PASSWORD,
  });
  if (await UserModel.findByEmailWithHash(input.email)) {
    console.log("Ya existe una cuenta con ADMIN_EMAIL. No se cambió nada.");
  } else {
    await AuthService.createUser(input, "administrator");
    console.log("Administrador creado. Utiliza la contraseña configurada en ADMIN_PASSWORD.");
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await closePool();
}

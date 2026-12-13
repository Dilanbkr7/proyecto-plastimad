import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import nodemailer from "nodemailer";
import { HttpError } from "../utils/http-error.js";

export const emailConfigured = () => Boolean(process.env.SMTP_HOST && process.env.SMTP_FROM);
const production = () => process.env.NODE_ENV === "production";

/**
 * Envía el enlace para restablecer la contraseña.
 * En desarrollo, sin SMTP configurado, el correo se guarda en backend/.data/mail.
 */
export async function sendRecovery(email: string, url: string) {
  const text = `Se solicitó restablecer tu contraseña de PLASTIMAD. Abre este enlace en los próximos 30 minutos:\n\n${url}\n\nSi no lo solicitaste, ignora este mensaje.`;
  if (!emailConfigured()) {
    if (production())
      throw new HttpError(
        503,
        "La recuperación de contraseña requiere que el administrador configure el correo.",
      );
    await mkdir(".data/mail", { recursive: true });
    const file = `.data/mail/${randomUUID()}.txt`;
    await writeFile(file, `Para: ${email}\n\n${text}`, { mode: 0o600 });
    console.log(`Correo de recuperación guardado en backend/${file}`);
    return;
  }
  const transport = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: process.env.SMTP_PORT === "465",
    requireTLS: process.env.SMTP_PORT !== "465",
    auth: process.env.SMTP_USER
      ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD }
      : undefined,
  });
  await transport.sendMail({
    from: process.env.SMTP_FROM,
    to: email,
    subject: "Restablece tu contraseña de PLASTIMAD",
    text,
  });
}

/** En producción no se acepta la solicitud si el correo no está configurado. */
export function assertEmailAvailable() {
  if (production() && !emailConfigured())
    throw new HttpError(
      503,
      "La recuperación por correo todavía no está configurada. Contacta al administrador.",
    );
}

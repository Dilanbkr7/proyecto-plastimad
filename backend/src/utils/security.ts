import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const derive = promisify(scrypt) as (
  password: string,
  salt: string,
  length: number,
) => Promise<Buffer>;

/** SHA-256 en hexadecimal: así se guardan los tokens de sesión. */
export const digest = (value: string) =>
  createHash("sha256").update(value).digest("hex");

/** Token aleatorio de 64 caracteres hexadecimales. */
export const token = () => randomBytes(32).toString("hex");

/** Contraseña protegida con scrypt y sal: "scrypt:<sal>:<hash>". */
export async function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  const key = await derive(password, salt, 64);
  return `scrypt:${salt}:${key.toString("hex")}`;
}

export async function verifyPassword(password: string, encoded: string) {
  const [scheme, salt, hash] = encoded.split(":");
  if (scheme !== "scrypt" || !salt || !hash) return false;
  const expected = Buffer.from(hash, "hex");
  const actual = await derive(password, salt, 64);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

/** Hash de relleno para que un correo inexistente tarde lo mismo en responder. */
export const DUMMY_HASH = `scrypt:${"0".repeat(32)}:${"0".repeat(128)}`;

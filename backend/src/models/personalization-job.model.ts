import type { ResultSetHeader, RowDataPacket } from "mysql2/promise";
import { getPool, type Db } from "../config/db.js";
import type { CatalogSelection, ColorPreference } from "../utils/personalization-rules.js";

export type PersonalizationJob = {
  id: string;
  phase: "generating" | "ready" | "error";
  source_image: Buffer | null;
  result_image: Buffer | null;
  preference: ColorPreference;
  excluded: string[];
  selection: CatalogSelection | null;
  reason: string | null;
  event_id: string | null;
  error_message: string | null;
};

const json = (value: unknown) => (typeof value === "string" ? JSON.parse(value) : value);

/** Trabajos de personalización (tabla personalization_jobs). Caducan solos. */
export const PersonalizationJobModel = {
  async deleteExpired(db: Db = getPool()) {
    await db.query("DELETE FROM personalization_jobs WHERE expires_at < CURRENT_TIMESTAMP(3)");
  },

  /** Crea el trabajo. Devuelve false si esa persona ya tiene uno en curso (índice único). */
  async create(
    job: { id: string; owner_hash: string; preference: ColorPreference; excluded: string[]; selection: CatalogSelection },
    db: Db = getPool(),
  ) {
    try {
      await db.query(
        `INSERT INTO personalization_jobs (id, owner_hash, phase, preference, excluded, selection, expires_at)
         VALUES (?, ?, 'generating', ?, ?, ?, CURRENT_TIMESTAMP(3) + INTERVAL 20 MINUTE)`,
        [job.id, job.owner_hash, JSON.stringify(job.preference), JSON.stringify(job.excluded), JSON.stringify(job.selection)],
      );
      return true;
    } catch (error) {
      if ((error as { code?: string }).code === "ER_DUP_ENTRY") return false;
      throw error;
    }
  },

  async find(id: string, ownerHash: string, db: Db = getPool()) {
    const [rows] = await db.query<RowDataPacket[]>(
      "SELECT * FROM personalization_jobs WHERE id = ? AND owner_hash = ? AND expires_at > CURRENT_TIMESTAMP(3)",
      [id, ownerHash],
    );
    const row = rows[0];
    if (!row) return null;
    return {
      ...row,
      preference: json(row.preference),
      excluded: json(row.excluded) ?? [],
      selection: json(row.selection),
    } as PersonalizationJob;
  },

  async setEvent(id: string, eventId: string, db: Db = getPool()) {
    await db.query("UPDATE personalization_jobs SET event_id = ? WHERE id = ?", [eventId, id]);
  },

  async fail(id: string, message: string, db: Db = getPool()) {
    await db.query(
      "UPDATE personalization_jobs SET phase = 'error', source_image = NULL, error_message = ? WHERE id = ?",
      [message, id],
    );
  },

  /** Imagen lista: se guarda 24 horas. */
  async ready(id: string, image: Uint8Array, db: Db = getPool()) {
    await db.query(
      `UPDATE personalization_jobs SET phase = 'ready', source_image = NULL, result_image = ?,
         expires_at = CURRENT_TIMESTAMP(3) + INTERVAL 24 HOUR WHERE id = ?`,
      [Buffer.from(image), id],
    );
  },

  /** Reserva el trabajo para que solo una consulta a la vez espere a Hugging Face. */
  async claim(id: string, eventId: string, seconds: number, db: Db = getPool()) {
    const [result] = await db.query<ResultSetHeader>(
      `UPDATE personalization_jobs SET lease_until = CURRENT_TIMESTAMP(3) + INTERVAL ? SECOND
       WHERE id = ? AND phase = 'generating' AND event_id = ? AND (lease_until IS NULL OR lease_until < CURRENT_TIMESTAMP(3))`,
      [seconds, id, eventId],
    );
    return result.affectedRows > 0;
  },

  async release(id: string, db: Db = getPool()) {
    await db.query("UPDATE personalization_jobs SET lease_until = NULL WHERE id = ?", [id]);
  },
};

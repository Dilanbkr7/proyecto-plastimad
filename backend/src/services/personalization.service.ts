import { randomInt, randomUUID } from "node:crypto";
import { env } from "../config/env.js";
import { PersonalizationJobModel, type PersonalizationJob } from "../models/personalization-job.model.js";
import { ProductModel } from "../models/product.model.js";
import { HttpError } from "../utils/http-error.js";
import {
  buildPersonalizationCatalog,
  eligibleCandidates,
  resolveProposal,
  type CatalogSelection,
  type ColorPreference,
} from "../utils/personalization-rules.js";
import { checkPhoto, finishEdit, hfEditor, startEdit } from "./huggingface.service.js";
import { limit } from "./rate-limit.service.js";

/** Espera máxima por consulta al editor de Hugging Face. */
const EDITOR_WAIT_MS = 32000;

async function catalog() {
  return buildPersonalizationCatalog(await ProductModel.list(false));
}

function pending(id: string) {
  return {
    status: "pending" as const,
    id,
    message: "Hugging Face recibió tu solicitud. Estamos esperando la imagen de Qwen…",
  };
}

async function load(id: string, ownerHash: string) {
  const job = await PersonalizationJobModel.find(id, ownerHash);
  if (!job)
    throw new HttpError(
      404,
      "La propuesta ha caducado o pertenece a otra sesión. Sube tu foto para comenzar de nuevo.",
    );
  return job;
}

async function jobResponse(job: PersonalizationJob) {
  if (job.phase === "error") throw new HttpError(502, job.error_message || "No se pudo generar la propuesta.");
  if (job.phase !== "ready") return pending(job.id);
  const proposal =
    job.selection &&
    resolveProposal(await catalog(), job.selection, job.preference, `/api/personalization/${job.id}/image`);
  if (!proposal)
    throw new HttpError(409, "El producto o color ya no está disponible. Genera otra propuesta con el catálogo actual.");
  return { status: "ready" as const, proposal: { ...proposal, reason: job.reason || "" } };
}

export const PersonalizationService = {
  /** Si se puede generar, el catálogo de macetas y colores, y el mensaje para el cliente. */
  async capabilities() {
    const collection = await catalog();
    const simulated = env.hf.simulate();
    const available = (simulated || Boolean(env.hf.token())) && collection.complete;
    return {
      available,
      simulated,
      catalog: collection,
      message: !collection.complete
        ? "Completa las seis macetas y sus referencias en el catálogo antes de generar."
        : !available
          ? "La personalización con IA está lista para activar. PLASTIMAD debe completar la conexión con Hugging Face para empezar a generar propuestas."
          : simulated
            ? "Modo de prueba: las propuestas son simuladas y no se envía tu foto a Hugging Face."
            : "Cada propuesta usa una maceta disponible del catálogo, elegida al azar entre las que aún no has probado en esta ronda. Qwen edita tu foto en una sola ejecución de Hugging Face.",
    };
  },

  /** Recibe la foto y empieza la propuesta con una maceta al azar de las que faltan por probar. */
  async submit(
    ownerHash: string,
    input: { photo: Uint8Array; preference: ColorPreference; excluded: string[] },
  ) {
    const capabilities = await this.capabilities();
    if (!capabilities.available) throw new HttpError(503, capabilities.message);
    const candidates = eligibleCandidates(capabilities.catalog.candidates, input.preference, input.excluded);
    if (!candidates.length)
      throw new HttpError(
        409,
        "Ya exploraste todas las macetas disponibles. Pulsa «Volver a explorar» para empezar otra ronda.",
      );
    checkPhoto(input.photo, "No pudimos abrir la fotografía. Usa JPG, PNG o WebP de hasta 4 MB.");
    await limit(`personalization:${ownerHash}`, 6, 3600);
    await limit("personalization:global", 18, 3600);
    await PersonalizationJobModel.deleteExpired();
    const candidate = candidates[randomInt(candidates.length)];
    const reference = candidate.references[randomInt(candidate.references.length)];
    const selection: CatalogSelection = { product_id: candidate.product.id, color: reference.color };
    const id = randomUUID();
    const created = await PersonalizationJobModel.create({
      id,
      owner_hash: ownerHash,
      preference: input.preference,
      excluded: input.excluded,
      selection,
    });
    if (!created)
      throw new HttpError(409, "Ya hay una propuesta en curso. Espera a que termine antes de generar otra.");
    if (capabilities.simulated) {
      // Modo de prueba: no se llama a Hugging Face; la propuesta muestra la foto enviada.
      await PersonalizationJobModel.ready(id, input.photo);
      return jobResponse(await load(id, ownerHash));
    }
    try {
      await PersonalizationJobModel.setEvent(id, await startEdit(input.photo, selection, candidates));
    } catch (error) {
      await PersonalizationJobModel.fail(
        id,
        error instanceof HttpError ? error.message : "No se pudo iniciar la IA. Intenta después.",
      );
      throw error;
    }
    return pending(id);
  },

  /** Consulta el trabajo: si Hugging Face terminó, guarda la imagen. */
  async poll(id: string, ownerHash: string) {
    const job = await load(id, ownerHash);
    if (job.phase !== "generating") return jobResponse(job);
    if (!job.event_id) return pending(id);
    if (!(await PersonalizationJobModel.claim(id, job.event_id, Math.ceil(EDITOR_WAIT_MS / 1000) + 25)))
      return pending(id);
    try {
      const editor = hfEditor();
      const data = await editor.result("infer", job.event_id, EDITOR_WAIT_MS);
      if (!job.selection || !resolveProposal(await catalog(), job.selection, job.preference, "/proposal.webp"))
        throw new HttpError(409, "El producto ya no está disponible. Genera otra propuesta.");
      await PersonalizationJobModel.ready(id, await finishEdit(data, editor));
      return jobResponse(await load(id, ownerHash));
    } catch (error) {
      await PersonalizationJobModel.fail(
        id,
        error instanceof HttpError ? error.message : "No pudimos completar la propuesta. Vuelve a intentar más tarde.",
      );
      throw error;
    } finally {
      await PersonalizationJobModel.release(id);
    }
  },

  async image(id: string, ownerHash: string) {
    const job = await load(id, ownerHash);
    if (job.phase !== "ready" || !job.result_image) throw new HttpError(404, "Imagen todavía no disponible.");
    return job.result_image;
  },

  /** Propuesta lista de esta sesión para guardarla con una compra; null si caducó o es de otra sesión. */
  async readyForOrder(id: string, ownerHash: string | null) {
    if (!ownerHash) return null;
    const job = await PersonalizationJobModel.find(id, ownerHash);
    if (!job || job.phase !== "ready" || !job.result_image || !job.selection) return null;
    return { image: job.result_image, selection: job.selection, reason: job.reason || "" };
  },
};

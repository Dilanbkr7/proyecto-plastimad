import { randomUUID } from "node:crypto";
import { transaction, type Db } from "../config/db.js";
import { planterCollection } from "../data/planter-collection.js";
import { AuditModel } from "../models/audit.model.js";
import { ProductMediaModel } from "../models/product-media.model.js";
import { ProductModel } from "../models/product.model.js";
import type { MediaKind, Product, ProductInput } from "../types/product.js";
import type { User } from "../types/user.js";
import { HttpError } from "../utils/http-error.js";
import { duplicateOf } from "../utils/product-rules.js";
import { imageType, isGlb } from "../utils/product-validation.js";

/** Máximo por archivo después de comprimirlo en el navegador. */
export const MEDIA_MAX_BYTES = 5_000_000;

/** Un solo cambio del catálogo a la vez, para que dos nombres iguales no entren juntos. */
async function withCatalogLock<T>(db: Db, work: () => Promise<T>) {
  await db.query("SELECT GET_LOCK('plastimad_catalog', 10)");
  try {
    return await work();
  } finally {
    await db.query("SELECT RELEASE_LOCK('plastimad_catalog')");
  }
}

export const isBaseProduct = (id: string) => planterCollection.some((item) => item.id === id);

export const ProductService = {
  list: (all: boolean) => ProductModel.list(all),

  /** Crea (sin id) o actualiza un producto. Responde 409 si el nombre ya existe. */
  async save(actor: User, input: ProductInput, id?: string): Promise<Product> {
    const saved = await transaction((db) =>
      withCatalogLock(db, async () => {
        const same = duplicateOf(input.name, await ProductModel.names(db), id ?? "");
        if (same)
          throw new HttpError(
            409,
            `Ya existe un producto llamado «${same.name}». Usa otro nombre o edita ese producto.`,
          );
        if (input.featured) await ProductModel.clearFeatured(db);
        const productId = id ?? randomUUID();
        if (id) {
          if (!(await ProductModel.findById(id, db)))
            throw new HttpError(404, "Producto no encontrado.");
          await ProductModel.update(id, input, db);
        } else await ProductModel.create(productId, input, db);
        await AuditModel.record(id ? "product.update" : "product.create", actor.id, productId, db);
        return (await ProductModel.findById(productId, db))!;
      }),
    );
    return saved;
  },

  /** Borrado real; los pedidos conservan una copia. Las 6 macetas base no se borran. */
  async remove(actor: User, id: string) {
    if (isBaseProduct(id))
      throw new HttpError(
        409,
        "Las 6 macetas base de la colección no se pueden eliminar: la portada y la propuesta con IA dependen de ellas.",
      );
    await transaction((db) =>
      withCatalogLock(db, async () => {
        if (!(await ProductModel.findById(id, db)))
          throw new HttpError(404, "Producto no encontrado.");
        await ProductModel.detachFromRequests(id, db);
        await ProductModel.delete(id, db);
        await AuditModel.record("product.delete", actor.id, id, db);
      }),
    );
  },

  /** Archivo para el navegador. Si el producto está oculto, solo lo ve el administrador. */
  async getMedia(id: string, kind: MediaKind, viewer: User | null | undefined) {
    const row = await ProductMediaModel.find(id, kind);
    if (!row) throw new HttpError(404, "Archivo no encontrado.");
    if ((!row.active || row.demo) && viewer?.role !== "administrator")
      throw new HttpError(404, "Archivo no encontrado.");
    return row;
  },

  async saveMedia(actor: User, id: string, kind: MediaKind, data: Buffer) {
    if (!(await ProductModel.findById(id))) throw new HttpError(404, "Producto no encontrado.");
    if (!data.byteLength) throw new HttpError(400, "El archivo está vacío.");
    if (data.byteLength > MEDIA_MAX_BYTES)
      throw new HttpError(413, "El archivo pesa más de 5 MB después de comprimirlo.");
    let contentType: string;
    if (kind === "model") {
      if (!isGlb(data))
        throw new HttpError(
          400,
          "El archivo no es un modelo GLB válido. Expórtalo como .glb (glTF binario).",
        );
      contentType = "model/gltf-binary";
    } else {
      const type = imageType(data);
      if (!type)
        throw new HttpError(400, "No se pudo abrir la foto. Usa una imagen JPG, PNG o WebP.");
      contentType = type;
    }
    // Cada subida tiene un ?v= nuevo para que el navegador no muestre la anterior.
    const url = `/api/products/${id}/${kind}?v=${Date.now()}`;
    await ProductMediaModel.save(id, kind, contentType, data);
    await ProductModel.setMediaUrl(id, kind, url);
    await AuditModel.record(`product.${kind}`, actor.id, id);
    return { url, bytes: data.byteLength };
  },

  async deleteMedia(id: string, kind: MediaKind) {
    if (!(await ProductModel.findById(id))) throw new HttpError(404, "Producto no encontrado.");
    await ProductMediaModel.delete(id, kind);
    await ProductModel.setMediaUrl(id, kind, "");
  },
};

import type { Request, Response } from "express";
import { ProductService } from "../services/product.service.js";
import type { MediaKind } from "../types/product.js";
import { HttpError } from "../utils/http-error.js";
import { parseProduct } from "../utils/product-validation.js";
import { parseUuid } from "../utils/validation.js";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function mediaTarget(req: Request): { id: string; kind: MediaKind } {
  const { id, kind } = req.params as { id: string; kind: string };
  if (!UUID.test(id)) throw new HttpError(404, "Archivo no encontrado.");
  if (kind !== "model" && kind !== "image") throw new HttpError(404, "Ruta no encontrada.");
  return { id, kind };
}

export const ProductsController = {
  /** GET /api/products (tienda) y /api/products?all=true (administrador). */
  async list(req: Request, res: Response) {
    const all = req.query.all === "true";
    if (all && req.user?.role !== "administrator") {
      if (!req.user) throw new HttpError(401, "Inicia sesión para continuar.");
      throw new HttpError(403, "No tienes permiso para esta operación.");
    }
    res.json({ products: await ProductService.list(all) });
  },

  /** POST /api/products */
  async create(req: Request, res: Response) {
    const product = await ProductService.save(req.user!, parseProduct(req.body, true));
    res.json({ product });
  },

  /** PATCH /api/products/:id */
  async update(req: Request, res: Response) {
    const id = parseUuid(req.params.id);
    const product = await ProductService.save(req.user!, parseProduct(req.body), id);
    res.json({ product });
  },

  /** DELETE /api/products/:id */
  async remove(req: Request, res: Response) {
    await ProductService.remove(req.user!, parseUuid(req.params.id));
    res.json({ ok: true });
  },

  /** GET /api/products/:id/image y /api/products/:id/model */
  async getMedia(req: Request, res: Response) {
    const { id, kind } = mediaTarget(req);
    const file = await ProductService.getMedia(id, kind, req.user);
    res
      .set({
        "Content-Type": file.content_type,
        "Cache-Control": "public, max-age=31536000, immutable",
        "X-Content-Type-Options": "nosniff",
      })
      .send(file.data);
  },

  /** PUT /api/products/:id/image|model con el archivo como cuerpo. */
  async putMedia(req: Request, res: Response) {
    const { id, kind } = mediaTarget(req);
    const data = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
    res.json(await ProductService.saveMedia(req.user!, id, kind, data));
  },

  /** DELETE /api/products/:id/image|model */
  async deleteMedia(req: Request, res: Response) {
    const { id, kind } = mediaTarget(req);
    await ProductService.deleteMedia(id, kind);
    res.json({ ok: true });
  },
};

import type { RowDataPacket } from "mysql2/promise";
import { getPool, type Db } from "../config/db.js";
import type { MediaKind } from "../types/product.js";

/** Fotos y modelos 3D subidos desde el panel, guardados en la base. */
export const ProductMediaModel = {
  async find(productId: string, kind: MediaKind, db: Db = getPool()) {
    const [rows] = await db.query<RowDataPacket[]>(
      `SELECT m.data, m.content_type, p.active, p.demo
       FROM product_media m JOIN products p ON p.id = m.product_id
       WHERE m.product_id = ? AND m.kind = ?`,
      [productId, kind],
    );
    return (rows[0] as
      | { data: Buffer; content_type: string; active: boolean; demo: boolean }
      | undefined) ?? null;
  },

  async save(productId: string, kind: MediaKind, contentType: string, data: Buffer, db: Db = getPool()) {
    await db.query(
      `INSERT INTO product_media (product_id, kind, content_type, data, bytes, updated_at)
       VALUES (?, ?, ?, ?, ?, NOW(3))
       ON DUPLICATE KEY UPDATE content_type = VALUES(content_type), data = VALUES(data),
         bytes = VALUES(bytes), updated_at = NOW(3)`,
      [productId, kind, contentType, data, data.byteLength],
    );
  },

  async delete(productId: string, kind: MediaKind, db: Db = getPool()) {
    await db.query("DELETE FROM product_media WHERE product_id = ? AND kind = ?", [productId, kind]);
  },
};

import type { ResultSetHeader, RowDataPacket } from "mysql2/promise";
import { getPool, type Db } from "../config/db.js";
import type { Product, ProductInput } from "../types/product.js";

const COLUMNS =
  "id,name,description,category,price_cents,unit,colors,sizes,model_url,image_url,active,demo,length_cm,width_cm,height_cm,featured,created_at";

/** MySQL devuelve JSON como objeto; otros motores compatibles, como texto. */
const list = (value: unknown): string[] =>
  Array.isArray(value) ? value : typeof value === "string" ? JSON.parse(value) : [];

function toProduct(row: RowDataPacket): Product {
  return { ...(row as Product), colors: list(row.colors), sizes: list(row.sizes) };
}

const values = (p: ProductInput) => [
  p.name,
  p.description,
  p.category,
  p.price_cents,
  JSON.stringify(p.colors),
  JSON.stringify(p.sizes),
  p.model_url,
  p.image_url,
  p.active,
  p.demo,
  p.length_cm,
  p.width_cm,
  p.height_cm,
  p.featured,
];

export const ProductModel = {
  /** Catálogo público (activos y no demostración) o completo para administración. */
  async list(all: boolean, db: Db = getPool()): Promise<Product[]> {
    const [rows] = await db.query<RowDataPacket[]>(
      `SELECT ${COLUMNS} FROM products ${all ? "" : "WHERE active = TRUE AND demo = FALSE"}
       ORDER BY created_at DESC LIMIT 500`,
    );
    return rows.map(toProduct);
  },

  async findById(id: string, db: Db = getPool()): Promise<Product | null> {
    const [rows] = await db.query<RowDataPacket[]>(
      `SELECT ${COLUMNS} FROM products WHERE id = ?`,
      [id],
    );
    return rows[0] ? toProduct(rows[0]) : null;
  },

  /** Producto destacado de la portada (activo y marcado como destacado). */
  async findFeatured(db: Db = getPool()): Promise<Product | null> {
    const [rows] = await db.query<RowDataPacket[]>(
      `SELECT ${COLUMNS} FROM products WHERE active = TRUE AND featured = TRUE LIMIT 1`,
    );
    return rows[0] ? toProduct(rows[0]) : null;
  },

  /** Productos a la venta para una compra; los bloquea en lectura hasta terminar. */
  async findForCheckout(ids: string[], db: Db): Promise<Product[]> {
    if (!ids.length) return [];
    const [rows] = await db.query<RowDataPacket[]>(
      `SELECT ${COLUMNS} FROM products
       WHERE id IN (?) AND active = TRUE AND demo = FALSE ORDER BY id LOCK IN SHARE MODE`,
      [ids],
    );
    return rows.map(toProduct);
  },

  async names(db: Db): Promise<{ id: string; name: string }[]> {
    const [rows] = await db.query<RowDataPacket[]>("SELECT id, name FROM products");
    return rows as { id: string; name: string }[];
  },

  async create(id: string, p: ProductInput, db: Db) {
    await db.query(
      `INSERT INTO products (name,description,category,price_cents,unit,colors,sizes,model_url,image_url,active,demo,length_cm,width_cm,height_cm,featured,id)
       VALUES (?,?,?,?,'unidad',?,?,?,?,?,?,?,?,?,?,?)`,
      [...values(p), id],
    );
  },

  async update(id: string, p: ProductInput, db: Db) {
    const [result] = await db.query<ResultSetHeader>(
      `UPDATE products SET name=?,description=?,category=?,price_cents=?,unit='unidad',colors=?,sizes=?,
       model_url=?,image_url=?,active=?,demo=?,length_cm=?,width_cm=?,height_cm=?,featured=? WHERE id=?`,
      [...values(p), id],
    );
    return result.affectedRows;
  },

  /** Solo un producto destacado: se quita la marca a los demás. */
  async clearFeatured(db: Db) {
    await db.query("UPDATE products SET featured = FALSE WHERE featured = TRUE");
  },

  async setMediaUrl(id: string, kind: "model" | "image", url: string, db: Db = getPool()) {
    await db.query(
      `UPDATE products SET ${kind === "model" ? "model_url" : "image_url"} = ? WHERE id = ?`,
      [url, id],
    );
  },

  /**
   * Los pedidos guardan una copia del producto (nombre, precio, colores...)
   * y dejan de apuntar a él, para poder borrarlo sin perder su historia.
   */
  async detachFromRequests(id: string, db: Db) {
    await db.query(
      `UPDATE requests r JOIN products p ON p.id = r.product_id
       SET r.product_snapshot = COALESCE(r.product_snapshot, JSON_OBJECT(
             'id', p.id, 'name', p.name, 'description', p.description, 'category', p.category,
             'price_cents', p.price_cents, 'unit', p.unit, 'colors', p.colors, 'sizes', p.sizes,
             'image_url', p.image_url, 'length_cm', p.length_cm, 'width_cm', p.width_cm,
             'height_cm', p.height_cm)),
           r.product_id = NULL
       WHERE p.id = ?`,
      [id],
    );
  },

  async delete(id: string, db: Db) {
    await db.query("DELETE FROM products WHERE id = ?", [id]);
  },
};

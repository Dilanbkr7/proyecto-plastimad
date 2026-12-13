/**
 * Carga (o actualiza) las 6 macetas base con sus fotos y modelos 3D de
 * frontend/public. Se puede repetir: usa id fijos y no duplica productos.
 * Uso: npm run db:seed
 */
import { closePool, transaction } from "../src/config/db.js";
import { planterCollection } from "../src/data/planter-collection.js";
import { PLANTER_COLOR_NAMES } from "../src/utils/product-rules.js";

/** Colores autorizados para las macetas base. */
const BASE_COLORS = PLANTER_COLOR_NAMES;

try {
  await transaction(async (db) => {
    for (const item of planterCollection)
      await db.query(
        `INSERT INTO products (id,name,description,category,price_cents,unit,colors,sizes,model_url,image_url,active,demo,featured,length_cm,width_cm,height_cm)
         VALUES (?,?,?,'Macetas',?,'unidad',?,?,?,?,TRUE,FALSE,FALSE,?,?,?)
         ON DUPLICATE KEY UPDATE name=VALUES(name), description=VALUES(description), category=VALUES(category),
           price_cents=VALUES(price_cents), colors=VALUES(colors), sizes=VALUES(sizes), model_url=VALUES(model_url),
           image_url=VALUES(image_url), active=TRUE, demo=FALSE, length_cm=VALUES(length_cm),
           width_cm=VALUES(width_cm), height_cm=VALUES(height_cm)`,
        [
          item.id,
          item.name,
          item.description,
          item.price_cents,
          JSON.stringify(BASE_COLORS),
          JSON.stringify([
            `${item.length_cm} × ${item.width_cm} × ${item.height_cm} cm · referencial del prototipo`,
          ]),
          `/models/coleccion/${item.slug}.glb`,
          `/images/coleccion/${item.slug}.webp`,
          item.length_cm,
          item.width_cm,
          item.height_cm,
        ],
      );
  });
  console.log(`Se cargaron las ${planterCollection.length} macetas base.`);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await closePool();
}

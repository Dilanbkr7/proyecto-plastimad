/**
 * Comprime un GLB en el navegador del administrador antes de subirlo.
 * El resultado es un archivo liviano (pocos MB) que se abre bien en un celular:
 * - geometría simplificada a 65 000 triángulos como máximo (Meshopt);
 * - texturas reducidas a 1024 px;
 * - geometría comprimida con EXT_meshopt_compression, que el visor 3D lee.
 * Nada sale del computador hasta que el archivo optimizado está listo.
 */
import { WebIO, type Document, type Texture } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import {
  dedup,
  getBounds,
  meshopt,
  prune,
  simplify,
  weld,
} from "@gltf-transform/functions";
import {
  MeshoptDecoder,
  MeshoptEncoder,
  MeshoptSimplifier,
} from "meshoptimizer";

export const modelLimits = {
  original: 200_000_000,
  optimized: 5_000_000,
};

export type OptimizedModel = {
  file: Blob;
  originalBytes: number;
  optimizedBytes: number;
  originalTriangles: number;
  optimizedTriangles: number;
  /** Proporciones del modelo: ancho (X), alto (Y) y profundidad (Z). */
  size: [number, number, number];
};

type DracoFactory = () => Promise<unknown>;
let draco: Promise<unknown> | null = null;
/** Los modelos exportados desde Blender suelen usar Draco: se usa el lector de public/decoders. */
function dracoDecoder() {
  draco ??= new Promise<unknown>((resolve, reject) => {
    const scope = window as unknown as { DracoDecoderModule?: DracoFactory };
    const ready = () =>
      scope.DracoDecoderModule!().then((module) => resolve(module), reject);
    if (scope.DracoDecoderModule) return ready();
    const script = document.createElement("script");
    script.src = "/decoders/draco/draco_decoder.js";
    script.async = true;
    script.onload = ready;
    script.onerror = () => {
      draco = null;
      reject(new Error("No se pudo cargar el lector Draco."));
    };
    document.head.append(script);
  });
  return draco;
}

function triangles(document: Document) {
  return document
    .getRoot()
    .listMeshes()
    .reduce(
      (total, mesh) =>
        total +
        mesh
          .listPrimitives()
          .reduce(
            (sum, p) =>
              sum +
              (p.getMode() === 4
                ? (p.getIndices()?.getCount() ||
                    p.getAttribute("POSITION")?.getCount() ||
                    0) / 3
                : 0),
            0,
          ),
      0,
    );
}

function usesExtension(bytes: Uint8Array, name: string) {
  // El bloque JSON empieza en el byte 20; su tamaño está en el byte 12.
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const length = view.getUint32(12, true);
  const json = new TextDecoder().decode(bytes.subarray(20, 20 + length));
  return json.includes(`"${name}"`);
}

async function resizeTexture(texture: Texture, max: number) {
  const image = texture.getImage();
  const mime = texture.getMimeType();
  const size = texture.getSize();
  if (
    !image ||
    !size ||
    !["image/png", "image/jpeg", "image/webp"].includes(mime)
  )
    return;
  const scale = Math.min(1, max / Math.max(size[0], size[1]));
  if (scale === 1 && image.byteLength < 400_000) return;
  const bitmap = await createImageBitmap(
    new Blob([image.slice()], { type: mime }),
  );
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(
      resolve,
      mime === "image/png" ? "image/png" : "image/jpeg",
      0.86,
    ),
  );
  if (!blob || blob.size >= image.byteLength) return;
  texture.setImage(new Uint8Array(await blob.arrayBuffer()));
  texture.setMimeType(blob.type);
  const uri = texture.getURI();
  if (uri)
    texture.setURI(
      uri.replace(/\.[a-z]+$/i, blob.type === "image/png" ? ".png" : ".jpg"),
    );
}

export async function optimizeModel(
  file: File,
  onStep: (message: string) => void = () => {},
): Promise<OptimizedModel> {
  if (!/\.glb$/i.test(file.name))
    throw new Error(
      "Sube el modelo en formato .glb (en Blender: Archivo › Exportar › glTF 2.0, formato binario .glb).",
    );
  if (file.size > modelLimits.original)
    throw new Error("El archivo supera 200 MB. Redúcelo antes de subirlo.");
  onStep("Leyendo el modelo…");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const view = new DataView(bytes.buffer);
  if (bytes.byteLength < 20 || view.getUint32(0, true) !== 0x46546c67)
    throw new Error("El archivo no es un GLB válido.");
  await Promise.all([
    MeshoptEncoder.ready,
    MeshoptSimplifier.ready,
    MeshoptDecoder.ready,
  ]);
  const dependencies: Record<string, unknown> = {
    "meshopt.decoder": MeshoptDecoder,
    "meshopt.encoder": MeshoptEncoder,
  };
  if (usesExtension(bytes, "KHR_draco_mesh_compression"))
    dependencies["draco3d.decoder"] = await dracoDecoder();
  const io = new WebIO()
    .registerExtensions(ALL_EXTENSIONS)
    .registerDependencies(dependencies);
  const attempt = async (maxTriangles: number, maxTexture: number) => {
    const document = await io.readBinary(bytes);
    // La geometría Draco se vuelve a escribir con Meshopt.
    document
      .getRoot()
      .listExtensionsUsed()
      .filter((e) => e.extensionName === "KHR_draco_mesh_compression")
      .forEach((e) => e.dispose());
    const before = triangles(document);
    if (!before) throw new Error("El modelo no tiene superficies visibles.");
    onStep("Simplificando la geometría…");
    await document.transform(
      dedup(),
      weld(),
      simplify({
        simplifier: MeshoptSimplifier,
        ratio: Math.min(1, maxTriangles / before),
        error: 0.002,
        lockBorder: true,
      }),
      prune(),
    );
    if (triangles(document) > maxTriangles * 1.5)
      await document.transform(
        simplify({
          simplifier: MeshoptSimplifier,
          ratio: maxTriangles / triangles(document),
          error: 0.01,
          lockBorder: false,
        }),
        prune(),
      );
    onStep("Reduciendo texturas…");
    for (const texture of document.getRoot().listTextures())
      await resizeTexture(texture, maxTexture);
    onStep("Comprimiendo…");
    await document.transform(
      meshopt({ encoder: MeshoptEncoder, level: "medium" }),
    );
    const scene = document.getRoot().listScenes()[0];
    if (!scene) throw new Error("El modelo no tiene una escena.");
    const bounds = getBounds(scene);
    const output = await io.writeBinary(document);
    // Se vuelve a leer: un archivo dañado nunca debe llegar a la tienda.
    const check = await io.readBinary(output);
    if (!check.getRoot().listMeshes().length)
      throw new Error("La compresión produjo un modelo vacío.");
    return {
      output,
      before,
      after: triangles(check),
      size: [0, 1, 2].map((i) => bounds.max[i] - bounds.min[i]) as [
        number,
        number,
        number,
      ],
    };
  };
  let result = await attempt(65_000, 1024);
  if (result.output.byteLength > modelLimits.optimized) {
    onStep("Todavía es pesado: comprimiendo un poco más…");
    result = await attempt(30_000, 512);
  }
  if (result.output.byteLength > modelLimits.optimized)
    throw new Error(
      "Incluso comprimido, el modelo pesa más de 5 MB. Reduce las texturas o la cantidad de detalles en Blender.",
    );
  return {
    file: new Blob([result.output.slice()], { type: "model/gltf-binary" }),
    originalBytes: file.size,
    optimizedBytes: result.output.byteLength,
    originalTriangles: Math.round(result.before),
    optimizedTriangles: Math.round(result.after),
    size: result.size,
  };
}

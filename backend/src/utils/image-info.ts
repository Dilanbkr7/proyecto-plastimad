/**
 * Reconoce una foto JPG, PNG o WebP por sus primeros bytes y lee su tamaño,
 * sin librerías de imágenes. Devuelve null si no es una de esas imágenes.
 */
export type ImageInfo = { type: "image/jpeg" | "image/png" | "image/webp"; width: number; height: number };

export function imageInfo(bytes: Uint8Array): ImageInfo | null {
  const b = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (b.length < 24) return null;
  // PNG: firma de 8 bytes y el bloque IHDR con ancho y alto.
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])))
    return valid({ type: "image/png", width: b.readUInt32BE(16), height: b.readUInt32BE(20) });
  // WebP: RIFF....WEBP con bloque VP8, VP8L o VP8X.
  if (b.toString("ascii", 0, 4) === "RIFF" && b.toString("ascii", 8, 12) === "WEBP" && b.length >= 30) {
    const chunk = b.toString("ascii", 12, 16);
    if (chunk === "VP8 ")
      return valid({ type: "image/webp", width: b.readUInt16LE(26) & 0x3fff, height: b.readUInt16LE(28) & 0x3fff });
    if (chunk === "VP8L") {
      const v = b.readUInt32LE(21);
      return valid({ type: "image/webp", width: (v & 0x3fff) + 1, height: ((v >> 14) & 0x3fff) + 1 });
    }
    if (chunk === "VP8X")
      return valid({ type: "image/webp", width: b.readUIntLE(24, 3) + 1, height: b.readUIntLE(27, 3) + 1 });
    return null;
  }
  // JPEG: recorre los segmentos hasta el marcador SOF con el tamaño.
  if (b[0] === 0xff && b[1] === 0xd8) {
    let i = 2;
    while (i + 9 < b.length) {
      if (b[i] !== 0xff) return null;
      const marker = b[i + 1];
      const length = b.readUInt16BE(i + 2);
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker))
        return valid({ type: "image/jpeg", width: b.readUInt16BE(i + 7), height: b.readUInt16BE(i + 5) });
      i += 2 + length;
    }
  }
  return null;
}

/** Limita el tamaño para no aceptar imágenes enormes (como hacía el original: 25 megapíxeles). */
function valid(info: ImageInfo) {
  return info.width > 0 && info.height > 0 && info.width * info.height <= 25_000_000 ? info : null;
}

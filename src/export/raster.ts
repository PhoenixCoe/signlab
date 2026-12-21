/** Pixel exports: sizing arithmetic and the print resolution written into PNG and JPEG files. */

/** Canvas limits that current desktop browsers can be relied on for. */
export const MAX_SIDE = 16384;
export const MAX_PIXELS = 160_000_000;

export interface PixelSize { w: number; h: number; dpi: number; tooBig: boolean }

/** Pixels for a drawing of wmm × hmm (already reduced to the print scale). */
export function pixelSize(wmm: number, hmm: number, by: { dpi: number } | { width: number }): PixelSize {
  const dpi = 'dpi' in by ? by.dpi : by.width / (wmm / 25.4);
  const w = Math.max(1, Math.round((wmm / 25.4) * dpi)), h = Math.max(1, Math.round((hmm / 25.4) * dpi));
  return { w, h, dpi, tooBig: w > MAX_SIDE || h > MAX_SIDE || w * h > MAX_PIXELS };
}

const CRC = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (d: Uint8Array) => {
  let c = 0xffffffff;
  for (const b of d) c = CRC[(c ^ b) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};

/** Insert a pHYs chunk (pixels per metre) straight after IHDR. */
export function withPngDpi(png: Uint8Array, dpi: number): Uint8Array<ArrayBuffer> {
  const ppm = Math.round(dpi / 0.0254);
  const chunk = new Uint8Array(21);
  const v = new DataView(chunk.buffer);
  v.setUint32(0, 9);
  chunk.set([0x70, 0x48, 0x59, 0x73], 4);
  v.setUint32(8, ppm);
  v.setUint32(12, ppm);
  chunk[16] = 1;
  v.setUint32(17, crc32(chunk.subarray(4, 17)));
  const cut = 8 + 25; // signature + IHDR
  const out = new Uint8Array(png.length + 21);
  out.set(png.subarray(0, cut));
  out.set(chunk, cut);
  out.set(png.subarray(cut), cut + 21);
  return out;
}

/** Set the density fields of the JFIF header, adding the header if the encoder left it out. */
export function withJpegDpi(jpg: Uint8Array, dpi: number): Uint8Array<ArrayBuffer> {
  const d = Math.min(65535, Math.max(1, Math.round(dpi)));
  const jfif = jpg[2] === 0xff && jpg[3] === 0xe0 && jpg[6] === 0x4a && jpg[7] === 0x46;
  let out: Uint8Array<ArrayBuffer>;
  if (jfif) out = new Uint8Array(jpg);
  else {
    out = new Uint8Array(jpg.length + 18);
    out.set([0xff, 0xd8, 0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 0, 0, 0, 0, 0, 0, 0]);
    out.set(jpg.subarray(2), 20);
  }
  out[13] = 1; // dots per inch
  out[14] = d >> 8; out[15] = d & 255;
  out[16] = d >> 8; out[17] = d & 255;
  return out;
}

export async function rasterise(svg: string, size: PixelSize, type: 'image/png' | 'image/jpeg', background: string | null, quality: number): Promise<Blob> {
  const sized = svg.replace(/^<svg([^>]*?)(\swidth="[^"]*")?(\sheight="[^"]*")?>/, (_, head) => `<svg${head} width="${size.w}" height="${size.h}">`);
  const url = URL.createObjectURL(new Blob([sized], { type: 'image/svg+xml' }));
  try {
    const img = new Image();
    await new Promise<void>((ok, fail) => { img.onload = () => ok(); img.onerror = () => fail(new Error('The browser could not draw the sign.')); img.src = url; });
    const canvas = document.createElement('canvas');
    canvas.width = size.w;
    canvas.height = size.h;
    const g = canvas.getContext('2d');
    if (!g) throw new Error('This browser cannot make an image that large. Lower the DPI or reduce the print scale.');
    if (background) { g.fillStyle = background; g.fillRect(0, 0, size.w, size.h); }
    g.drawImage(img, 0, 0, size.w, size.h);
    const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, type, quality));
    if (!blob) throw new Error('This browser cannot make an image that large. Lower the DPI or reduce the print scale.');
    const bytes = new Uint8Array(await blob.arrayBuffer());
    return new Blob([type === 'image/png' ? withPngDpi(bytes, size.dpi) : withJpegDpi(bytes, size.dpi)], { type });
  } finally {
    URL.revokeObjectURL(url);
  }
}

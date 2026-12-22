/** Pictures on a sign, read back to pixels so that a PDF can hold them. Runs in the browser. */
import type { Node, Scene } from '../engine/scene';
import type { PdfPicture, PdfPictures } from './pdf';

const hrefs = (nodes: Node[]): string[] => nodes.flatMap((n) => (n.k === 'image' ? [n.href] : n.k === 'group' ? hrefs(n.nodes) : []));

async function squeeze(bytes: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([bytes as BlobPart]).stream().pipeThrough(new CompressionStream('deflate'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

async function decode(href: string): Promise<PdfPicture> {
  const img = new Image();
  img.src = href;
  await img.decode();
  // A picture is kept at up to 2400 px on its long side: enough for print, small enough for a file.
  const long = Math.max(img.naturalWidth, img.naturalHeight) || 1;
  const k = Math.min(1, 2400 / long);
  const w = Math.max(1, Math.round((img.naturalWidth || 300) * k)), h = Math.max(1, Math.round((img.naturalHeight || 300) * k));
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const g = canvas.getContext('2d');
  if (!g) throw new Error('This browser cannot read the picture back for the PDF.');
  g.drawImage(img, 0, 0, w, h);
  const px = g.getImageData(0, 0, w, h).data;
  const rgb = new Uint8Array(w * h * 3), alpha = new Uint8Array(w * h);
  let clear = false;
  for (let i = 0, j = 0; i < px.length; i += 4, j++) {
    rgb[j * 3] = px[i]; rgb[j * 3 + 1] = px[i + 1]; rgb[j * 3 + 2] = px[i + 2];
    alpha[j] = px[i + 3];
    if (px[i + 3] !== 255) clear = true;
  }
  return { w, h, colour: await squeeze(rgb), ...(clear ? { alpha: await squeeze(alpha) } : {}) };
}

export async function loadPictures(scene: Scene): Promise<PdfPictures> {
  const out: PdfPictures = new Map();
  for (const href of new Set(hrefs(scene.nodes))) {
    try { out.set(href, await decode(href)); } catch { throw new Error('A picture on the sign could not be read back for the PDF. Try removing it, or save as SVG or PNG instead.'); }
  }
  return out;
}

/** Vector PDF of a scene: every shape stays a path, at a true physical page size. */
import { mul, parsePath, parseTransform, type M } from '../engine/path';
import type { Node, Scene } from '../engine/scene';

export { parsePath, parseTransform };

export interface PdfColour { mode: 'rgb' | 'cmyk'; cmyk?: Record<string, [number, number, number, number]> }
/** A picture decoded to pixels and squeezed with zlib, ready to sit in the file as it is. */
export interface PdfPicture { w: number; h: number; colour: Uint8Array; alpha?: Uint8Array }
export type PdfPictures = Map<string, PdfPicture>;
interface Ctx { colour: PdfColour; pictures: PdfPictures; used: string[] }

const f = (v: number) => (Math.round(v * 1000) / 1000).toString();
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);

function fillOp(hex: string, colour: PdfColour): string {
  const full = hex.length === 4 ? `#${[...hex.slice(1)].map((c) => c + c).join('')}` : hex;
  if (colour.mode === 'rgb') return `${rgb(full).map(f).join(' ')} rg`;
  const listed = colour.cmyk?.[full.toUpperCase()];
  if (listed) return `${listed.map((v) => f(v / 100)).join(' ')} k`;
  const [r, g, b] = rgb(full);
  const k = 1 - Math.max(r, g, b);
  const c = k === 1 ? [0, 0, 0] : [r, g, b].map((v) => (1 - v - k) / (1 - k));
  return `${[...c, k].map(f).join(' ')} k`;
}

function draw(n: Node, m: M, cx: Ctx, out: string[]) {
  const colour = cx.colour;
  if (n.k === 'text' || n.k === 'raw') return;
  if (n.k === 'image') {
    if (!cx.pictures.has(n.href)) return;
    let at = cx.used.indexOf(n.href);
    if (at < 0) at = cx.used.push(n.href) - 1;
    // The picture is a unit square standing up in PDF space; lay it on the box it fills on the sign.
    const a = mul(m, [n.w, 0, 0, -n.h, n.x, n.y + n.h]);
    out.push('q', `${a.map(f).join(' ')} cm`, `/Im${at} Do`, 'Q');
    return;
  }
  const t = mul(m, parseTransform(n.tf));
  if (n.k === 'group') { n.nodes.forEach((c) => draw(c, t, cx, out)); return; }
  const filled = !!n.fill && n.fill !== 'none';
  if (!filled && !n.stroke) return;
  const P = (x: number, y: number) => `${f(t[0] * x + t[2] * y + t[4])} ${f(t[1] * x + t[3] * y + t[5])}`;
  const ops = parsePath(n.d).map((s) => (s[0] === 'Z' ? 'h' : s[0] === 'M' ? `${P(s[1], s[2])} m` : s[0] === 'L' ? `${P(s[1], s[2])} l`
    : `${P(s[1], s[2])} ${P(s[3], s[4])} ${P(s[5], s[6])} c`));
  if (!ops.length) return;
  const line = () => {
    if (!n.stroke || !n.sw) return;
    const width = n.sw * Math.sqrt(Math.abs(t[0] * t[3] - t[1] * t[2]));
    out.push(fillOp(n.stroke, colour).replace(/ rg$/, ' RG').replace(/ k$/, ' K'), `${f(width)} w ${n.under && !n.miter ? '1 j 1 J' : '0 j 0 J'}${n.miter ? ' 4 M' : ''}`, ...ops, 'S');
  };
  // A stroke round lettering sits behind it, so half of it shows outside each letter.
  if (n.under) line();
  if (filled) out.push(fillOp(n.fill, colour), ...ops, n.rule === 'evenodd' ? 'f*' : 'f');
  if (!n.under) line();
}

/** PDF's largest page without extensions, in points. */
export const MAX_PAGE = 14400;

const latin = (t: string) => Uint8Array.from(t, (c) => c.charCodeAt(0) & 255);

export function sceneToPdf(scene: Scene, scale: number, colour: PdfColour = { mode: 'rgb' }, title = 'Sign', pictures: PdfPictures = new Map()): Uint8Array<ArrayBuffer> {
  const k = ((scene.unitMm / scale) * 72) / 25.4;
  const W = scene.w * k, H = scene.h * k;
  if (W > MAX_PAGE || H > MAX_PAGE) throw new Error('The page would be larger than PDF allows. Choose a smaller print scale.');
  const body: string[] = [];
  const cx: Ctx = { colour, pictures, used: [] };
  scene.nodes.forEach((n) => draw(n, [k, 0, 0, -k, 0, H], cx, body));
  const stream = body.join('\n');
  const safe = title.replace(/[^\x20-\x7e]/g, '?').replace(/[()\\]/g, '\\$&');
  // Objects 1 to 5 are fixed; each picture then takes one (or two, with see-through parts).
  const images: { head: string; data: Uint8Array }[] = [];
  const refs = cx.used.map((href, i) => {
    const pic = pictures.get(href)!;
    const id = 6 + images.length;
    const mask = pic.alpha ? id + 1 : 0;
    images.push({ head: `<< /Type /XObject /Subtype /Image /Width ${pic.w} /Height ${pic.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /FlateDecode${mask ? ` /SMask ${mask} 0 R` : ''} /Length ${pic.colour.length} >>`, data: pic.colour });
    if (pic.alpha) images.push({ head: `<< /Type /XObject /Subtype /Image /Width ${pic.w} /Height ${pic.h} /ColorSpace /DeviceGray /BitsPerComponent 8 /Filter /FlateDecode /Length ${pic.alpha.length} >>`, data: pic.alpha });
    return `/Im${i} ${id} 0 R`;
  });
  const objects: (string | { head: string; data: Uint8Array })[] = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${f(W)} ${f(H)}] /Resources << ${refs.length ? `/XObject << ${refs.join(' ')} >>` : ''} >> /Contents 4 0 R >>`,
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    `<< /Title (${safe}) /Producer (SignLab) >>`,
    ...images,
  ];
  const chunks: Uint8Array[] = [];
  let size = 0;
  const put = (b: Uint8Array | string) => { const u = typeof b === 'string' ? latin(b) : b; chunks.push(u); size += u.length; };
  put('%PDF-1.4\n');
  const offsets = objects.map((o, i) => {
    const at = size;
    if (typeof o === 'string') put(`${i + 1} 0 obj\n${o}\nendobj\n`);
    else { put(`${i + 1} 0 obj\n${o.head}\nstream\n`); put(o.data); put('\nendstream\nendobj\n'); }
    return at;
  });
  const xref = size;
  put(`xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`);
  put(`trailer\n<< /Size ${objects.length + 1} /Root 1 0 R /Info 5 0 R >>\nstartxref\n${xref}\n%%EOF`);
  const out = new Uint8Array(size);
  let at = 0;
  for (const c of chunks) { out.set(c, at); at += c.length; }
  return out;
}

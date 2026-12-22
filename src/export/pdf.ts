/** Vector PDF of a scene: every shape stays a path, at a true physical page size. */
import { mul, parsePath, parseTransform, type M } from '../engine/path';
import type { Node, Scene } from '../engine/scene';

export { parsePath, parseTransform };

export interface PdfColour { mode: 'rgb' | 'cmyk'; cmyk?: Record<string, [number, number, number, number]> }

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

function draw(n: Node, m: M, colour: PdfColour, out: string[]) {
  // Pictures the user added are not carried into a vector PDF.
  if (n.k === 'text' || n.k === 'raw' || n.k === 'image') return;
  const t = mul(m, parseTransform(n.tf));
  if (n.k === 'group') { n.nodes.forEach((c) => draw(c, t, colour, out)); return; }
  const filled = !!n.fill && n.fill !== 'none';
  if (!filled && !n.stroke) return;
  const P = (x: number, y: number) => `${f(t[0] * x + t[2] * y + t[4])} ${f(t[1] * x + t[3] * y + t[5])}`;
  const ops = parsePath(n.d).map((s) => (s[0] === 'Z' ? 'h' : s[0] === 'M' ? `${P(s[1], s[2])} m` : s[0] === 'L' ? `${P(s[1], s[2])} l`
    : `${P(s[1], s[2])} ${P(s[3], s[4])} ${P(s[5], s[6])} c`));
  if (!ops.length) return;
  const line = () => {
    if (!n.stroke || !n.sw) return;
    const width = n.sw * Math.sqrt(Math.abs(t[0] * t[3] - t[1] * t[2]));
    out.push(fillOp(n.stroke, colour).replace(/ rg$/, ' RG').replace(/ k$/, ' K'), `${f(width)} w ${n.under ? '1 j 1 J' : '0 j 0 J'}`, ...ops, 'S');
  };
  // A stroke round lettering sits behind it, so half of it shows outside each letter.
  if (n.under) line();
  if (filled) out.push(fillOp(n.fill, colour), ...ops, n.rule === 'evenodd' ? 'f*' : 'f');
  if (!n.under) line();
}

/** PDF's largest page without extensions, in points. */
export const MAX_PAGE = 14400;

export function sceneToPdf(scene: Scene, scale: number, colour: PdfColour = { mode: 'rgb' }, title = 'Sign'): Uint8Array<ArrayBuffer> {
  const k = ((scene.unitMm / scale) * 72) / 25.4;
  const W = scene.w * k, H = scene.h * k;
  if (W > MAX_PAGE || H > MAX_PAGE) throw new Error('The page would be larger than PDF allows. Choose a smaller print scale.');
  const body: string[] = [];
  scene.nodes.forEach((n) => draw(n, [k, 0, 0, -k, 0, H], colour, body));
  const stream = body.join('\n');
  const safe = title.replace(/[^\x20-\x7e]/g, '?').replace(/[()\\]/g, '\\$&');
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${f(W)} ${f(H)}] /Resources << >> /Contents 4 0 R >>`,
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    `<< /Title (${safe}) /Producer (SignLab) >>`,
  ];
  let text = '%PDF-1.4\n';
  const offsets = objects.map((o, i) => { const at = text.length; text += `${i + 1} 0 obj\n${o}\nendobj\n`; return at; });
  const xref = text.length;
  text += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`;
  text += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R /Info 5 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return new TextEncoder().encode(text);
}

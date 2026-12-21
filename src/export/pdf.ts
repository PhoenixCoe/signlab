/** Vector PDF of a scene: every shape stays a path, at a true physical page size. */
import type { Node, Scene } from '../engine/scene';

type M = [number, number, number, number, number, number];
const mul = (a: M, b: M): M => [
  a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3],
  a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5],
];

export function parseTransform(tf: string | undefined): M {
  let m: M = [1, 0, 0, 1, 0, 0];
  for (const [, name, args] of (tf ?? '').matchAll(/(\w+)\(([^)]*)\)/g)) {
    const v = args.split(/[\s,]+/).filter(Boolean).map(Number);
    if (name === 'translate') m = mul(m, [1, 0, 0, 1, v[0], v[1] ?? 0]);
    else if (name === 'scale') m = mul(m, [v[0], 0, 0, v[1] ?? v[0], 0, 0]);
    else if (name === 'matrix') m = mul(m, v as M);
    else if (name === 'rotate') {
      const r = (v[0] * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r), cx = v[1] ?? 0, cy = v[2] ?? 0;
      m = mul(mul(mul(m, [1, 0, 0, 1, cx, cy]), [c, s, -s, c, 0, 0]), [1, 0, 0, 1, -cx, -cy]);
    }
  }
  return m;
}

type Seg = ['M', number, number] | ['L', number, number] | ['C', number, number, number, number, number, number] | ['Z'];

/** An elliptical arc as cubic curves (SVG 1.1, appendix F.6). */
function arc(x0: number, y0: number, rx: number, ry: number, rot: number, large: number, sweep: number, x: number, y: number): Seg[] {
  if (!rx || !ry) return [['L', x, y]];
  const phi = (rot * Math.PI) / 180, cos = Math.cos(phi), sin = Math.sin(phi);
  const dx = (x0 - x) / 2, dy = (y0 - y) / 2;
  const px = cos * dx + sin * dy, py = -sin * dx + cos * dy;
  rx = Math.abs(rx); ry = Math.abs(ry);
  const grow = (px * px) / (rx * rx) + (py * py) / (ry * ry);
  if (grow > 1) { rx *= Math.sqrt(grow); ry *= Math.sqrt(grow); }
  const num = rx * rx * ry * ry - rx * rx * py * py - ry * ry * px * px;
  const k = (large === sweep ? -1 : 1) * Math.sqrt(Math.max(0, num / (rx * rx * py * py + ry * ry * px * px)));
  const cxp = (k * rx * py) / ry, cyp = (-k * ry * px) / rx;
  const cx = cos * cxp - sin * cyp + (x0 + x) / 2, cy = sin * cxp + cos * cyp + (y0 + y) / 2;
  const angle = (ux: number, uy: number) => Math.atan2(uy, ux);
  const start = angle((px - cxp) / rx, (py - cyp) / ry);
  let delta = angle((-px - cxp) / rx, (-py - cyp) / ry) - start;
  if (!sweep && delta > 0) delta -= 2 * Math.PI;
  if (sweep && delta < 0) delta += 2 * Math.PI;
  const n = Math.max(1, Math.ceil(Math.abs(delta) / (Math.PI / 2) - 1e-9));
  const step = delta / n, h = (4 / 3) * Math.tan(step / 4);
  const at = (t: number) => [cx + rx * Math.cos(t) * cos - ry * Math.sin(t) * sin, cy + rx * Math.cos(t) * sin + ry * Math.sin(t) * cos];
  const tangent = (t: number) => [-rx * Math.sin(t) * cos - ry * Math.cos(t) * sin, -rx * Math.sin(t) * sin + ry * Math.cos(t) * cos];
  return Array.from({ length: n }, (_, i): Seg => {
    const a = start + i * step, b = a + step;
    const p = at(a), q = at(b), d = tangent(a), e = tangent(b);
    return ['C', p[0] + h * d[0], p[1] + h * d[1], q[0] - h * e[0], q[1] - h * e[1], q[0], q[1]];
  });
}

const ARGS: Record<string, number> = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7, Z: 0 };

/** Any SVG path data as absolute moves, lines, cubics and closes. */
export function parsePath(d: string): Seg[] {
  const out: Seg[] = [];
  const re = /([MLHVCSQTAZmlhvcsqtaz])|([-+]?(?:\d*\.\d+|\d+\.?)(?:[eE][-+]?\d+)?)/g;
  let pos = 0;
  const skip = () => { while (pos < d.length && /[\s,]/.test(d[pos])) pos++; };
  const read = (flag: boolean): number => {
    skip();
    if (flag) return Number(d[pos++]); // arc flags may be written without separators
    re.lastIndex = pos;
    const m = re.exec(d);
    if (!m || m.index !== pos || m[2] === undefined) throw new Error('Bad path data');
    pos = re.lastIndex;
    return Number(m[2]);
  };
  let cmd = '', x = 0, y = 0, sx = 0, sy = 0, cpx = 0, cpy = 0, qx = 0, qy = 0, prev = '';
  for (;;) {
    skip();
    if (pos >= d.length) break;
    if (/[a-z]/i.test(d[pos])) cmd = d[pos++];
    else if (cmd === 'M') cmd = 'L';
    else if (cmd === 'm') cmd = 'l';
    const U = cmd.toUpperCase(), rel = cmd !== U;
    const v = Array.from({ length: ARGS[U] }, (_, i) => read(U === 'A' && (i === 3 || i === 4)));
    const ox = rel ? x : 0, oy = rel ? y : 0;
    if (U === 'Z') { out.push(['Z']); x = sx; y = sy; }
    else if (U === 'M') { x = ox + v[0]; y = oy + v[1]; sx = x; sy = y; out.push(['M', x, y]); }
    else if (U === 'L') { x = ox + v[0]; y = oy + v[1]; out.push(['L', x, y]); }
    else if (U === 'H') { x = ox + v[0]; out.push(['L', x, y]); }
    else if (U === 'V') { y = oy + v[0]; out.push(['L', x, y]); }
    else if (U === 'C' || U === 'S') {
      const c = U === 'C' ? [ox + v[0], oy + v[1], ox + v[2], oy + v[3], ox + v[4], oy + v[5]]
        : [/[CS]/.test(prev) ? 2 * x - cpx : x, /[CS]/.test(prev) ? 2 * y - cpy : y, ox + v[0], oy + v[1], ox + v[2], oy + v[3]];
      out.push(['C', c[0], c[1], c[2], c[3], c[4], c[5]]);
      cpx = c[2]; cpy = c[3]; x = c[4]; y = c[5];
    } else if (U === 'Q' || U === 'T') {
      const ax = U === 'Q' ? ox + v[0] : /[QT]/.test(prev) ? 2 * x - qx : x;
      const ay = U === 'Q' ? oy + v[1] : /[QT]/.test(prev) ? 2 * y - qy : y;
      const ex = ox + v[U === 'Q' ? 2 : 0], ey = oy + v[U === 'Q' ? 3 : 1];
      out.push(['C', x + (2 / 3) * (ax - x), y + (2 / 3) * (ay - y), ex + (2 / 3) * (ax - ex), ey + (2 / 3) * (ay - ey), ex, ey]);
      qx = ax; qy = ay; x = ex; y = ey;
    } else if (U === 'A') {
      const ex = ox + v[5], ey = oy + v[6];
      out.push(...arc(x, y, v[0], v[1], v[2], v[3], v[4], ex, ey));
      x = ex; y = ey;
    }
    prev = U;
  }
  return out;
}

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
  if (n.k === 'text') return;
  const t = mul(m, parseTransform(n.tf));
  if (n.k === 'group') { n.nodes.forEach((c) => draw(c, t, colour, out)); return; }
  if (!n.fill || n.fill === 'none') return;
  const P = (x: number, y: number) => `${f(t[0] * x + t[2] * y + t[4])} ${f(t[1] * x + t[3] * y + t[5])}`;
  const ops = parsePath(n.d).map((s) => (s[0] === 'Z' ? 'h' : s[0] === 'M' ? `${P(s[1], s[2])} m` : s[0] === 'L' ? `${P(s[1], s[2])} l`
    : `${P(s[1], s[2])} ${P(s[3], s[4])} ${P(s[5], s[6])} c`));
  if (ops.length) out.push(fillOp(n.fill, colour), ...ops, n.rule === 'evenodd' ? 'f*' : 'f');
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

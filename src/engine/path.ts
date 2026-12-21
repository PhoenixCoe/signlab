/** SVG path data and transforms, for anything that has to measure or redraw a scene. */
export type M = [number, number, number, number, number, number];
export const mul = (a: M, b: M): M => [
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

export type Seg = ['M', number, number] | ['L', number, number] | ['C', number, number, number, number, number, number] | ['Z'];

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

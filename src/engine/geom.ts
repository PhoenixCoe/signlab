export type Pt = [number, number];
export const num = (v: number) => Math.round(v * 1000) / 1000;

export function rrect(x: number, y: number, w: number, h: number, r = 0): string {
  const rr = Math.max(0, Math.min(r, w / 2, h / 2));
  if (!rr) return `M${num(x)} ${num(y)}h${num(w)}v${num(h)}h${num(-w)}Z`;
  return `M${num(x + rr)} ${num(y)}h${num(w - 2 * rr)}a${num(rr)} ${num(rr)} 0 0 1 ${num(rr)} ${num(rr)}v${num(h - 2 * rr)}` +
    `a${num(rr)} ${num(rr)} 0 0 1 ${num(-rr)} ${num(rr)}h${num(-(w - 2 * rr))}a${num(rr)} ${num(rr)} 0 0 1 ${num(-rr)} ${num(-rr)}` +
    `v${num(-(h - 2 * rr))}a${num(rr)} ${num(rr)} 0 0 1 ${num(rr)} ${num(-rr)}Z`;
}

/** Rectangle with its own radius at each corner: top left, top right, bottom right, bottom left. */
export function rrect4(x: number, y: number, w: number, h: number, [tl, tr, br, bl]: [number, number, number, number]): string {
  const a = (r: number, dx: number, dy: number) => (r ? `a${num(r)} ${num(r)} 0 0 1 ${num(dx)} ${num(dy)}` : '');
  return `M${num(x + tl)} ${num(y)}h${num(w - tl - tr)}${a(tr, tr, tr)}v${num(h - tr - br)}${a(br, -br, br)}` +
    `h${num(-(w - br - bl))}${a(bl, -bl, -bl)}v${num(-(h - bl - tl))}${a(tl, tl, -tl)}Z`;
}

export const poly = (pts: Pt[]) => 'M' + pts.map((p) => `${num(p[0])} ${num(p[1])}`).join('L') + 'Z';

/** Polygon with a circular arc of radius radii[i] at vertex i (convex or concave). */
export function roundedPoly(pts: Pt[], radii: number[]): string {
  const n = pts.length;
  let d = '';
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i + n - 1) % n], p = pts[i], p1 = pts[(i + 1) % n];
    const a: Pt = [p0[0] - p[0], p0[1] - p[1]], b: Pt = [p1[0] - p[0], p1[1] - p[1]];
    const la = Math.hypot(...a), lb = Math.hypot(...b);
    const cos = Math.max(-1, Math.min(1, (a[0] * b[0] + a[1] * b[1]) / (la * lb)));
    const theta = Math.acos(cos);
    let r = radii[i] ?? 0;
    let t = r ? r / Math.tan(theta / 2) : 0;
    const max = Math.min(la, lb) / 2;
    if (t > max) { t = max; r = t * Math.tan(theta / 2); }
    const s: Pt = [p[0] + (a[0] / la) * t, p[1] + (a[1] / la) * t];
    const e: Pt = [p[0] + (b[0] / lb) * t, p[1] + (b[1] / lb) * t];
    const sweep = (p[0] - p0[0]) * (p1[1] - p[1]) - (p[1] - p0[1]) * (p1[0] - p[0]) > 0 ? 1 : 0;
    d += `${i ? 'L' : 'M'}${num(s[0])} ${num(s[1])}`;
    if (r > 0.0001) d += `A${num(r)} ${num(r)} 0 0 ${sweep} ${num(e[0])} ${num(e[1])}`;
  }
  return d + 'Z';
}

/** Inward parallel offset of a convex polygon listed clockwise on screen (y down). */
export function offsetPoly(pts: Pt[], d: number): Pt[] {
  const n = pts.length;
  const lines = pts.map((p, i) => {
    const q = pts[(i + 1) % n];
    const dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy);
    return { p: [p[0] - (dy / l) * d, p[1] + (dx / l) * d] as Pt, v: [dx / l, dy / l] as Pt };
  });
  return lines.map((b, i) => {
    const a = lines[(i + n - 1) % n];
    const den = a.v[0] * b.v[1] - a.v[1] * b.v[0];
    if (Math.abs(den) < 1e-9) return b.p;
    const t = ((b.p[0] - a.p[0]) * b.v[1] - (b.p[1] - a.p[1]) * b.v[0]) / den;
    return [a.p[0] + a.v[0] * t, a.p[1] + a.v[1] * t] as Pt;
  });
}

export function rotatePts(pts: Pt[], deg: number, cx = 0, cy = 0): Pt[] {
  const r = (deg * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r);
  return pts.map(([x, y]) => [cx + (x - cx) * c - (y - cy) * s, cy + (x - cx) * s + (y - cy) * c] as Pt);
}

export function bbox(pts: Pt[]) {
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const x = Math.min(...xs), y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
}

/** Point at compass bearing (0 = up, 90 = right) and radius from a centre. */
export const polar = (cx: number, cy: number, r: number, bearing: number): Pt => {
  const a = (bearing * Math.PI) / 180;
  return [cx + r * Math.sin(a), cy - r * Math.cos(a)];
};

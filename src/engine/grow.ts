/**
 * Room round a library drawing. The sign's own board is stretched, not covered: the border keeps its
 * thickness and its corners, and only the straight runs between them are made longer.
 */
import { mul, parsePath, parseTransform, type M, type Seg } from './path';
import { boundsOf, coloursOf } from './parts';
import { num } from './geom';
import type { Node } from './scene';

export interface Pad { l: number; t: number; r: number; b: number }

const area = (s: Seg[]): number => {
  let best = 0, sum = 0, x0 = 0, y0 = 0, px = 0, py = 0;
  const close = () => { sum += px * y0 - x0 * py; best = Math.max(best, Math.abs(sum) / 2); sum = 0; };
  for (const g of s) {
    if (g[0] === 'M') { if (sum) close(); x0 = px = g[1]; y0 = py = g[2]; continue; }
    if (g[0] === 'Z') { close(); px = x0; py = y0; continue; }
    const x = g[g.length - 2] as number, y = g[g.length - 1] as number;
    sum += px * y - x * py; px = x; py = y;
  }
  if (sum) close();
  return best;
};

/** Whether a shape is a board: it reaches nearly to every edge of the drawing and is nearly a rectangle. */
function isBoard(n: Node, m: M, all: { x: number; y: number; w: number; h: number }): boolean {
  if (n.k !== 'path' || n.stroke) return false;
  const t = mul(m, parseTransform(n.tf));
  if (Math.abs(t[1]) > 1e-9 || Math.abs(t[2]) > 1e-9 || t[0] <= 0 || t[3] <= 0) return false;
  const b = boundsOf([{ ...n, tf: undefined }], t);
  if (!b || b.w < all.w * 0.88 || b.h < all.h * 0.88) return false;
  return area(parsePath(n.d)) >= b.w * b.h / (t[0] * t[3]) * 0.9;
}

function stretch(n: Extract<Node, { k: 'path' }>, m: M, mid: [number, number], pad: Pad): Node {
  const t = mul(m, parseTransform(n.tf));
  const out = parsePath(n.d).map((g): Seg => {
    if (g[0] === 'Z') return g;
    const v: number[] = [...g.slice(1)] as number[];
    for (let i = 0; i < v.length; i += 2) {
      const sx = t[0] * v[i] + t[4], sy = t[3] * v[i + 1] + t[5];
      v[i] += (sx < mid[0] ? -pad.l : pad.r) / t[0];
      v[i + 1] += (sy < mid[1] ? -pad.t : pad.b) / t[3];
    }
    return [g[0], ...v] as Seg;
  });
  const d = out.map((g) => (g[0] === 'Z' ? 'Z' : `${g[0]}${(g.slice(1) as number[]).map(num).join(' ')}`)).join('');
  return { ...n, d };
}

/** The drawing with its board stretched to cover `pad` more on each side; null when the drawing has no rectangular board. */
export function stretchBoard(nodes: Node[], pad: Pad): Node[] | null {
  const all = boundsOf(nodes);
  if (!all) return null;
  const mid: [number, number] = [all.x + all.w / 2, all.y + all.h / 2];
  let found = false;
  const go = (list: Node[], m: M): Node[] => list.map((n): Node => {
    if (n.k === 'group') return { ...n, nodes: go(n.nodes, mul(m, parseTransform(n.tf))) };
    if (isBoard(n, m, all)) { found = true; return stretch(n as Extract<Node, { k: 'path' }>, m, mid, pad); }
    return n;
  });
  const out = go(nodes, [1, 0, 0, 1, 0, 0]);
  return found ? out : null;
}

/** The area a path covers: its outline less the holes cut out of it. */
const covered = (d: string): number => {
  const subs = d.split(/(?=M)/).filter(Boolean).map((v) => area(parsePath(v))).sort((a, b) => b - a);
  return Math.max(0, (subs[0] ?? 0) - subs.slice(1).reduce((n, v) => n + v, 0));
};

/**
 * The two big shapes that make up a sign's body, as the keys of their parts: the background, which shows
 * the most, and the border round it. A drawing may paint the border as a ring or as a full board under the
 * face, so what each shows is its area less whatever is painted over it.
 */
export function bodyOf(nodes: Node[]): { background: string[]; border: string[] } {
  const all = boundsOf(nodes);
  if (!all) return { background: [], border: [] };
  const found: { key: string; area: number; colour?: string }[] = [];
  const go = (list: Node[], m: M) => list.forEach((n) => {
    if (n.k !== 'group') return;
    const t = mul(m, parseTransform(n.tf));
    if (n.id?.startsWith('art.')) {
      const b = boundsOf(n.nodes, t);
      if (!b || b.w < all.w * 0.7 || b.h < all.h * 0.7) return;
      const k = Math.abs(t[0] * t[3] - t[1] * t[2]);
      let sum = 0;
      const add = (l: Node[], q: M) => l.forEach((c) => {
        if (c.k === 'group') add(c.nodes, mul(q, parseTransform(c.tf)));
        else if (c.k === 'path') sum += covered(c.d) * Math.abs(mul(q, parseTransform(c.tf))[0] * mul(q, parseTransform(c.tf))[3]);
      });
      add(n.nodes, m);
      found.push({ key: n.id, area: sum || k, colour: coloursOf(n.nodes)[0] });
      return;
    }
    go(n.nodes, t);
  });
  go(nodes, [1, 0, 0, 1, 0, 0]);
  // Painted later means on top: each shape shows its own area less what the shapes after it cover.
  const shown = found.map((f, i) => ({ ...f, area: f.area - found.slice(i + 1).reduce((n, g) => n + g.area, 0) }));
  const order = [...shown].sort((a, b) => b.area - a.area);
  const back = order[0], edge = order[1] && order[1].colour !== back?.colour ? order[1] : undefined;
  // A thin rim of the same colour round the border belongs to the background, as on a blank sign.
  const same = (c?: string) => (c ? shown.filter((v) => v.colour === c).map((v) => v.key) : []);
  return { background: same(back?.colour), border: same(edge?.colour) };
}

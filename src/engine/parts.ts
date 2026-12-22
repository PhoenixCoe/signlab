/**
 * The parts of a drawing that can be picked up: where each one is, and the user's moves, removals
 * and strokes applied to them. Layouts name their parts with `part(id, nodes)`.
 */
import { mul, parsePath, parseTransform, type M } from './path';
import type { Box, Node, Scene } from './scene';
import type { Edits } from './model';

export interface Rect { x: number; y: number; w: number; h: number }
export interface Part {
  key: string;
  box: Rect;
  /** The centre a map arm turns about, in sign units. */
  pivot?: [number, number];
  /** The colours the piece was drawn in, before any change of yours. */
  colours?: string[];
}

const real = (c: string | undefined) => !!c && c !== 'none' && c !== 'transparent' && c !== 'currentColor';
/** The colours a piece is drawn in, in the order they first appear. */
export function coloursOf(nodes: Node[]): string[] {
  const seen = new Set<string>();
  const go = (list: Node[]) => list.forEach((n) => {
    if (n.k === 'group') go(n.nodes);
    else if (n.k === 'path') { if (real(n.fill)) seen.add(n.fill); if (real(n.stroke)) seen.add(n.stroke!); }
  });
  go(nodes);
  return [...seen];
}
function recolour(nodes: Node[], to: Record<string, string>): Node[] {
  return nodes.map((n) => {
    if (n.k === 'group') return { ...n, nodes: recolour(n.nodes, to) };
    if (n.k !== 'path') return n;
    return { ...n, fill: real(n.fill) && to[n.fill] ? to[n.fill] : n.fill, ...(real(n.stroke) && to[n.stroke!] ? { stroke: to[n.stroke!] } : {}) };
  });
}

const ONE: M = [1, 0, 0, 1, 0, 0];

interface Span { x0: number; y0: number; x1: number; y1: number }
const none = (): Span => ({ x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity });
const take = (s: Span, x: number, y: number) => {
  if (x < s.x0) s.x0 = x;
  if (y < s.y0) s.y0 = y;
  if (x > s.x1) s.x1 = x;
  if (y > s.y1) s.y1 = y;
};

function measure(nodes: Node[], m: M, span: Span) {
  for (const n of nodes) {
    if (n.k === 'text' || n.k === 'raw') continue;
    if (n.k === 'image') {
      for (const [x, y] of [[n.x, n.y], [n.x + n.w, n.y], [n.x, n.y + n.h], [n.x + n.w, n.y + n.h]]) take(span, m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]);
      continue;
    }
    const t = mul(m, parseTransform(n.tf));
    if (n.k === 'group') { measure(n.nodes, t, span); continue; }
    for (const s of parsePath(n.d)) {
      for (let i = 1; i + 1 < s.length; i += 2) {
        const x = s[i] as number, y = s[i + 1] as number;
        take(span, t[0] * x + t[2] * y + t[4], t[1] * x + t[3] * y + t[5]);
      }
    }
  }
}

/** The smallest rectangle round some shapes, or null if they draw nothing. */
export function boundsOf(nodes: Node[], m: M = ONE): Rect | null {
  const s = none();
  measure(nodes, m, s);
  return s.x1 >= s.x0 ? { x: s.x0, y: s.y0, w: s.x1 - s.x0, h: s.y1 - s.y0 } : null;
}

/** Gives every piece of lettering an outline `w` sign units outside each letter. */
export function stroked(nodes: Node[], m: M, stroke: { w: number; colour: string }, ink: boolean): Node[] {
  return nodes.map((n): Node => {
    if (n.k === 'text' || n.k === 'raw' || n.k === 'image') return n;
    const t = mul(m, parseTransform(n.tf));
    if (n.k === 'group') return { ...n, nodes: stroked(n.nodes, t, stroke, ink || !!n.ink) };
    if (!ink) return n;
    const k = Math.sqrt(Math.abs(t[0] * t[3] - t[1] * t[2])) || 1;
    return { ...n, stroke: stroke.colour || n.fill, sw: (2 * stroke.w) / k, under: true };
  });
}

/** A movement in sign units, expressed in the units of a group drawn under `m`. */
function local(m: M, [dx, dy]: [number, number]): [number, number] {
  const det = m[0] * m[3] - m[1] * m[2] || 1;
  return [(m[3] * dx - m[2] * dy) / det, (m[0] * dy - m[1] * dx) / det];
}

const union = (a: Rect, b: Rect): Rect => {
  const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y);
  return { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y };
};

const ident = (m: M) => m.every((v, i) => Math.abs(v - ONE[i]) < 1e-9);
const matrix = (m: M) => `matrix(${m.map((v) => +v.toFixed(6)).join(' ')})`;

/** Takes every part out of the groups round it, keeping where it is drawn, so that they can be painted in any order. */
function lift(nodes: Node[], rank: Map<string, number>): { under: Node[]; parts: Node[] } {
  const lifted: { rank: number; n: number; node: Node }[] = [];
  const pull = (list: Node[], m: M): Node[] => list.flatMap((n): Node[] => {
    if (n.k !== 'group') return [n];
    if (n.id) {
      lifted.push({ rank: rank.get(n.id) ?? Infinity, n: lifted.length, node: ident(m) ? n : { k: 'group', tf: matrix(m), nodes: [n] } });
      return [];
    }
    return [{ ...n, nodes: pull(n.nodes, mul(m, parseTransform(n.tf))) }];
  });
  const under = pull(nodes, ONE);
  return { under, parts: lifted.sort((a, b) => (a.rank === b.rank ? a.n - b.n : a.rank - b.rank)).map((l) => l.node) };
}

/** Applies the user's changes to a drawing and lists its parts, in the order they are painted. */
export function withParts<S extends Scene>(scene: S, edits?: Edits): S & { parts: Part[] } {
  const hidden = new Set(edits?.hidden);
  const parts = new Map<string, Part>();
  /** For each resized part: how much bigger, and the point it grows about. */
  const sized = new Map<string, { k: number; x: number; y: number }>();
  const walk = (nodes: Node[], m: M): Node[] => nodes.flatMap((n): Node[] => {
    if (n.k !== 'group') return [n];
    const t = mul(m, parseTransform(n.tf));
    if (!n.id) return [{ ...n, nodes: walk(n.nodes, t) }];
    const key = n.id;
    if (hidden.has(key)) return [];
    const was = coloursOf(n.nodes);
    const to = edits?.colours?.[key];
    if (to && Object.keys(to).length) n = { ...n, nodes: recolour(n.nodes, to) };
    const stroke = edits?.stroke[key];
    // A piece cut out of an official drawing is as good a candidate for a stroke as lettering is.
    let out: Node = stroke && stroke.w > 0 ? { ...n, nodes: stroked(n.nodes, t, stroke, !!n.ink || (key.startsWith('art.') || key.startsWith('words.'))) } : n;
    const by = edits?.moves[key];
    const k = edits?.scale?.[key] ?? 1;
    let box = boundsOf(n.nodes, t);
    const pivot: [number, number] | undefined = n.pivot && [
      t[0] * n.pivot[0] + t[2] * n.pivot[1] + t[4], t[1] * n.pivot[0] + t[3] * n.pivot[1] + t[5],
    ];
    if (k !== 1 && box) {
      const cx = box.x + box.w / 2, cy = box.y + box.h / 2;
      sized.set(key, { k, x: cx, y: cy });
      const det = m[0] * m[3] - m[1] * m[2] || 1;
      const [lx, ly] = local(m, [cx - m[4], cy - m[5]]);
      if (det) out = { k: 'group', tf: `translate(${+lx.toFixed(4)} ${+ly.toFixed(4)}) scale(${+k.toFixed(5)}) translate(${+(-lx).toFixed(4)} ${+(-ly).toFixed(4)})`, nodes: [out] };
      box = { x: cx - (box.w * k) / 2, y: cy - (box.h * k) / 2, w: box.w * k, h: box.h * k };
    }
    if (by) {
      const [x, y] = local(m, by);
      out = { k: 'group', tf: `translate(${+x.toFixed(4)} ${+y.toFixed(4)})`, nodes: [out] };
      if (box) box = { ...box, x: box.x + by[0], y: box.y + by[1] };
    }
    if (box) {
      const seen = parts.get(key);
      parts.set(key, { key: key, box: seen ? union(seen.box, box) : box, pivot: pivot ?? seen?.pivot, colours: [...new Set([...(seen?.colours ?? []), ...was])] });
    }
    return [out];
  });
  let nodes = walk(scene.nodes, ONE);
  let list = [...parts.values()];
  if (edits?.order?.length) {
    const rank = new Map(edits.order.map((key, i) => [key, i]));
    const l = lift(nodes, rank);
    nodes = [...l.under, ...l.parts];
    list = list.map((p, n) => ({ p, n, r: rank.get(p.key) ?? Infinity })).sort((a, b) => (a.r === b.r ? a.n - b.n : a.r - b.r)).map((v) => v.p);
  }
  const tiles: Box[] = scene.tiles.filter((t) => !(t.field && hidden.has(t.field))).map((t) => {
    const g = t.field ? sized.get(t.field) : undefined;
    const by = t.field ? edits?.moves[t.field] : undefined;
    let v = g ? { ...t, x: g.x + (t.x - g.x) * g.k, y: g.y + (t.y - g.y) * g.k, w: t.w * g.k, h: t.h * g.k } : t;
    if (by) v = { ...v, x: v.x + by[0], y: v.y + by[1] };
    return v;
  });
  return { ...scene, nodes, tiles, parts: list };
}

/**
 * Splits a sign picture into pieces that can be picked up, without changing what is painted or in
 * which order. Large shapes are the sign face; smaller ones that touch or nearly touch are one piece.
 */
export function clusters(nodes: Node[], m: M, prefix: string): Node[] {
  const boxes = nodes.map((n) => boundsOf([n], m));
  const all = boundsOf(nodes, m);
  if (!all) return nodes;
  const area = all.w * all.h, gap = all.w * 0.025;
  const face = nodes.map((n, i) => { const b = boxes[i]; return (n.k === 'group' && !!n.id) || !b || b.w * b.h > area * 0.3 || (b.w > all.w * 0.8 && b.h > all.h * 0.8); });
  const up = nodes.map((_, i) => i);
  const root = (i: number): number => (up[i] === i ? i : (up[i] = root(up[i])));
  for (let i = 0; i < nodes.length; i++) {
    if (face[i]) continue;
    for (let j = i + 1; j < nodes.length; j++) {
      if (face[j]) continue;
      const a = boxes[i]!, b = boxes[j]!;
      const apartX = Math.max(a.x, b.x) - Math.min(a.x + a.w, b.x + b.w);
      const apartY = Math.max(a.y, b.y) - Math.min(a.y + a.h, b.y + b.h);
      if (apartX < gap && apartY < gap) up[root(j)] = root(i);
    }
  }
  const names = new Map<number, string>();
  const out: Node[] = [];
  nodes.forEach((n, i) => {
    if (face[i]) {
      // The face, border and any large shape can be picked, coloured and moved like the rest.
      if (n.k === 'group') { out.push(n); return; }
      const id = `${prefix}.${names.size}`;
      names.set(-1 - i, id);
      out.push({ k: 'group', id, nodes: [n] });
      return;
    }
    const r = root(i);
    if (!names.has(r)) names.set(r, `${prefix}.${names.size}`);
    const id = names.get(r)!;
    const last = out[out.length - 1];
    if (last && last.k === 'group' && last.id === id) last.nodes.push(n);
    else out.push({ k: 'group', id, nodes: [n] });
  });
  return out;
}

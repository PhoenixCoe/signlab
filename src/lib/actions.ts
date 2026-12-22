/**
 * What can be done to a group of picked parts at once: move, copy, delete, line up, space out, change which
 * sits on which, lock, hide and tie together. Every function takes a drawing and gives back a new one.
 */
import { drawItem, newId } from '@/engine/free';
import type { Built } from '@/engine/layout';
import type { Doc, FreeItem } from '@/engine/model';
import { mul, parseTransform, type M } from '@/engine/path';
import type { Rect } from '@/engine/parts';
import { group, type Node } from '@/engine/scene';
import { addItem } from './add';
import { editsOf, findItem, isFreeDoc, moveBy, removePart, setItem, withEdits } from './fields';
import { backingMargin, growFrames, regionOf, settleKeys, gapOf as boardGap, reach as reachOf } from './frames';

export const union = (boxes: Rect[]): Rect | null => {
  if (!boxes.length) return null;
  const x = Math.min(...boxes.map((b) => b.x)), y = Math.min(...boxes.map((b) => b.y));
  return { x, y, w: Math.max(...boxes.map((b) => b.x + b.w)) - x, h: Math.max(...boxes.map((b) => b.y + b.h)) - y };
};
export const boxOf = (built: Built, key: string): Rect | undefined => built.parts.find((p) => p.key === key)?.box;
export const boxesOf = (built: Built, keys: string[]): Rect[] => keys.flatMap((k) => boxOf(built, k) ?? []);

/** Everything tied together with a part comes with it. */
export function expand(d: Doc, keys: string[]): string[] {
  const groups = editsOf(d).groups ?? [];
  const out = new Set(keys);
  for (const k of keys) for (const g of groups) if (g.includes(k)) g.forEach((m) => out.add(m));
  return [...out];
}

/** Parts that can be picked on the sign: shown, and not locked. */
export function pickable(d: Doc, built: Built): string[] {
  const e = editsOf(d);
  return built.parts.map((p) => p.key).filter((k) => !e.locked?.includes(k) && !e.hidden.includes(k));
}

export function moveMany(d: Doc, keys: string[], dx: number, dy: number): Doc {
  // A thing on a board that is moving too goes along with the board, so it is not moved twice.
  const going = keys.filter((k) => { const p = findItem(d, k)?.parent; return !(p && keys.includes(p)); });
  return going.reduce((now, k) => moveBy(now, k, dx, dy), d);
}

export function removeMany(d: Doc, keys: string[]): Doc {
  // Take away the ones the standard draws last, so that list numbers of the others stay right while going.
  const order = [...keys].sort((a, b) => b.localeCompare(a, undefined, { numeric: true }));
  const out = order.reduce((now, k) => removePart(now, k), d);
  const e = editsOf(out);
  return e.groups ? withEdits(out, { groups: e.groups.map((g) => g.filter((k) => !keys.includes(k))).filter((g) => g.length > 1) }) : out;
}

// ---------------------------------------------------------------- copies
const matrix = (m: M) => `matrix(${m.map((v) => +v.toFixed(6)).join(' ')})`;

function findAll(nodes: Node[], id: string, m: M, out: { nodes: Node[]; m: M }[]) {
  for (const n of nodes) {
    if (n.k !== 'group') continue;
    const t = mul(m, parseTransform(n.tf));
    if (n.id === id) out.push({ nodes: n.nodes, m: t });
    else findAll(n.nodes, id, t, out);
  }
}

/** A piece of the drawing as a copy the user owns: its shapes, one unit wide and centred on the origin. */
function pieceOf(built: Built, key: string, box: Rect): Node[] {
  const found: { nodes: Node[]; m: M }[] = [];
  findAll(built.nodes, key, [1, 0, 0, 1, 0, 0], found);
  const cx = box.x + box.w / 2, cy = box.y + box.h / 2, k = 1 / (box.w || 1);
  return [group(`scale(${+k.toFixed(8)}) translate(${+(-cx).toFixed(4)} ${+(-cy).toFixed(4)})`, found.map((f) => group(matrix(f.m), f.nodes)))];
}

/** How far a copy sits from the original. */
const away = (built: Built) => (built.unit === 'in' ? 1 : built.unit === 'sw' ? 4 : Math.max(10, Math.round(Math.min(built.w, built.h) * 0.03)));

/** The picked parts as items the user owns, ready to be put on a sign. */
export function copiesOf(d: Doc, built: Built, keys: string[], by = 0): FreeItem[] {
  const out: FreeItem[] = [];
  const made = new Map<string, string>();
  // A board is copied with what is on it.
  const wanted = isFreeDoc(d) ? [...new Set([...keys, ...d.free.items.filter((v) => v.parent && keys.includes(v.parent)).map((v) => v.id)])] : keys;
  for (const key of wanted) {
    const item = findItem(d, key);
    if (item) {
      const id = newId();
      made.set(item.id, id);
      out.push({ ...structuredClone(item), id, x: item.x + by, y: item.y + by });
      continue;
    }
    const box = boxOf(built, key);
    if (!box || box.w <= 0 || box.h <= 0) continue;
    out.push({
      id: newId(), kind: 'copy', art: pieceOf(built, key, box), x: box.x + box.w / 2 + by, y: box.y + box.h / 2 + by, w: box.w, h: box.h, rot: 0,
      fill: '#000000', stroke: '', strokeW: 0, radius: 0, text: '', font: '', align: 'centre', shape: 'rect', sign: '',
    });
  }
  // What was on a copied board is on the copy; a copy of something on a board that was not copied stays on that board.
  return out.map((v) => (v.parent && made.has(v.parent) ? { ...v, parent: made.get(v.parent) } : v));
}

/** Puts things on the sign, and says which ones they are. */
export function place(d: Doc, items: FreeItem[]): { doc: Doc; keys: string[] } {
  return { doc: items.reduce((now, it) => addItem(now, it), d), keys: items.map((v) => v.id) };
}

/** Makes a copy of each picked part, a little way off. */
export function duplicate(d: Doc, built: Built, keys: string[]): { doc: Doc; keys: string[] } {
  return place(d, copiesOf(d, built, keys, away(built)));
}

// ---------------------------------------------------------------- lining up
export type Align = 'left' | 'centre' | 'right' | 'top' | 'middle' | 'bottom';

/** Lines parts up against each other when there are several, or against the sign when there is one. */
export function align(d: Doc, built: Built, keys: string[], how: Align, to: 'parts' | 'sign' = keys.length > 1 ? 'parts' : 'sign'): Doc {
  // Against the sign means against the board the parts are on, when they are all on the same one.
  const owner = to === 'sign' && isFreeDoc(d) ? new Set(keys.map((k) => findItem(d, k)?.parent ?? '')) : null;
  const board = owner && owner.size === 1 && [...owner][0] ? d.free.items.find((v) => v.id === [...owner][0]) : undefined;
  const ref = to === 'sign' ? (board ? regionOf(board) : { x: 0, y: 0, w: built.w, h: built.h }) : union(boxesOf(built, keys));
  if (!ref) return d;
  return keys.reduce((now, k) => {
    const b = boxOf(built, k);
    if (!b) return now;
    const dx = how === 'left' ? ref.x - b.x : how === 'centre' ? ref.x + ref.w / 2 - (b.x + b.w / 2) : how === 'right' ? ref.x + ref.w - (b.x + b.w) : 0;
    const dy = how === 'top' ? ref.y - b.y : how === 'middle' ? ref.y + ref.h / 2 - (b.y + b.h / 2) : how === 'bottom' ? ref.y + ref.h - (b.y + b.h) : 0;
    return moveBy(now, k, dx, dy);
  }, d);
}

/** Spaces three or more parts so that the gaps between them are equal. */
export function distribute(d: Doc, built: Built, keys: string[], axis: 'across' | 'down'): Doc {
  const x = axis === 'across';
  const list = keys.flatMap((k) => { const b = boxOf(built, k); return b ? [{ k, b }] : []; }).sort((a, b) => (x ? a.b.x - b.b.x : a.b.y - b.b.y));
  if (list.length < 3) return d;
  const size = (b: Rect) => (x ? b.w : b.h);
  const start = x ? list[0].b.x : list[0].b.y;
  const end = x ? list[list.length - 1].b.x + list[list.length - 1].b.w : list[list.length - 1].b.y + list[list.length - 1].b.h;
  const gap = (end - start - list.reduce((n, v) => n + size(v.b), 0)) / (list.length - 1);
  let at = start;
  return list.reduce((now, { k, b }) => {
    const by = at - (x ? b.x : b.y);
    at += size(b) + gap;
    return Math.abs(by) < 1e-6 ? now : moveBy(now, k, x ? by : 0, x ? 0 : by);
  }, d);
}

/** Signs one below the next, centred on the top one, with `gap` between them: how plates are hung below a sign. */
export function stackDown(d: Doc, built: Built, keys: string[], gap: number): Doc {
  const list = keys.flatMap((k) => { const b = boxOf(built, k); return b ? [{ k, b }] : []; }).sort((a, b) => a.b.y - b.b.y);
  if (list.length < 2) return d;
  const cx = list[0].b.x + list[0].b.w / 2;
  let y = list[0].b.y + list[0].b.h + gap;
  return list.slice(1).reduce((now, { k, b }) => {
    const by = y - b.y, bx = cx - (b.x + b.w / 2);
    y += b.h + gap;
    return moveBy(now, k, bx, by);
  }, d);
}

// ---------------------------------------------------------------- which sits on which
export type Stack = 'front' | 'back' | 'forward' | 'backward';

export function arrange(d: Doc, built: Built, keys: string[], how: Stack): Doc {
  const all = built.parts.map((p) => p.key);
  const set = new Set(keys);
  let list = [...all];
  if (how === 'front') list = [...all.filter((k) => !set.has(k)), ...all.filter((k) => set.has(k))];
  else if (how === 'back') list = [...all.filter((k) => set.has(k)), ...all.filter((k) => !set.has(k))];
  else if (how === 'forward') for (let i = list.length - 2; i >= 0; i--) { if (set.has(list[i]) && !set.has(list[i + 1])) [list[i], list[i + 1]] = [list[i + 1], list[i]]; }
  else for (let i = 1; i < list.length; i++) { if (set.has(list[i]) && !set.has(list[i - 1])) [list[i], list[i - 1]] = [list[i - 1], list[i]]; }
  list = settleKeys(d, list);
  return list.join('|') === all.join('|') ? d : withEdits(d, { order: list });
}

/** Moves one layer to a place in the list, as when it is dragged there. `to` counts from the bottom. */
export function placeAt(d: Doc, built: Built, key: string, to: number): Doc {
  const list = built.parts.map((p) => p.key).filter((k) => k !== key);
  list.splice(Math.max(0, Math.min(list.length, to)), 0, key);
  return withEdits(d, { order: settleKeys(d, list) });
}

// ---------------------------------------------------------------- lock, hide, tie together
const toggle = (list: string[] | undefined, keys: string[], on: boolean) => {
  const rest = (list ?? []).filter((k) => !keys.includes(k));
  return on ? [...rest, ...keys] : rest;
};
export const lock = (d: Doc, keys: string[], on: boolean): Doc => withEdits(d, { locked: toggle(editsOf(d).locked, keys, on) });
export const hide = (d: Doc, keys: string[], on: boolean): Doc => withEdits(d, { hidden: toggle(editsOf(d).hidden, keys, on) });
export const isLocked = (d: Doc, key: string) => !!editsOf(d).locked?.includes(key);

export function tie(d: Doc, keys: string[]): Doc {
  if (keys.length < 2) return d;
  const e = editsOf(d);
  const rest = (e.groups ?? []).map((g) => g.filter((k) => !keys.includes(k))).filter((g) => g.length > 1);
  return withEdits(d, { groups: [...rest, keys] });
}
export function untie(d: Doc, keys: string[]): Doc {
  const e = editsOf(d);
  return withEdits(d, { groups: (e.groups ?? []).filter((g) => !g.some((k) => keys.includes(k))) });
}
export const tiedTogether = (d: Doc, keys: string[]) => (editsOf(d).groups ?? []).some((g) => keys.some((k) => g.includes(k)));

/** Rename one layer, as the layers list shows it. An empty name goes back to the automatic one. */
export const rename = (d: Doc, key: string, name: string): Doc => {
  const names = { ...(editsOf(d).names ?? {}) };
  if (name.trim()) names[key] = name.trim(); else delete names[key];
  return withEdits(d, { names });
};

export { setItem };

// ---------------------------------------------------------------- the sign as a frame
const gapOf = (f: Doc['free']) => boardGap(f.unit);
const reach = reachOf;
function span(f: Doc['free']): [number, number, number, number] | null {
  if (!f.items.length) return null;
  const r = f.items.map(reach);
  return [Math.min(...r.map((v) => v[0])), Math.min(...r.map((v) => v[1])), Math.max(...r.map((v) => v[2])), Math.max(...r.map((v) => v[3]))];
}
// A design made of boards with no backing board of its own has no margin round them.
// A backing board keeps at least 50 mm clear round the signs on it.
const edge = (f: Doc['free']) => (f.items.some((v) => v.kind === 'frame') ? (f.bg ? f.borderW + backingMargin(f.unit) : 0) : f.borderW + gapOf(f));

/** How far a blank sign has to grow on each side to hold everything on it, or null if it already does. */
export function growthOf(d: Doc): { l: number; t: number; r: number; b: number } | null {
  if (!isFreeDoc(d) || d.free.grow === false) return null;
  // Boards grow first; then the backing board grows to hold them.
  const grown = growFrames(d);
  const f = grown.free, box = span(f), m = edge(f);
  if (!box) return null;
  const g = { l: Math.max(0, m - box[0]), t: Math.max(0, m - box[1]), r: Math.max(0, box[2] + m - f.w), b: Math.max(0, box[3] + m - f.h) };
  const round = (v: number) => (v < 0.01 ? 0 : Math.round(v * 100) / 100);
  const out = { l: round(g.l), t: round(g.t), r: round(g.r), b: round(g.b) };
  if (out.l || out.t || out.r || out.b) return out;
  return grown === d ? null : out;
}
/** The sign made big enough for everything on it; anything put on the left or top edge pushes the rest along. */
export function growToFit(d0: Doc): Doc {
  const g = growthOf(d0);
  if (!g) return d0;
  const d = growFrames(d0);
  const f = d.free;
  return { ...d, free: { ...f, w: f.w + g.l + g.r, h: f.h + g.t + g.b, items: f.items.map((v) => ({ ...v, x: v.x + g.l, y: v.y + g.t })) } };
}
/** The sign cut or stretched to fit what is on it, with an even margin. */
export function fitToContents(d: Doc): Doc {
  if (!isFreeDoc(d)) return d;
  const f = d.free, box = span(f), m = edge(f);
  if (!box) return d;
  return { ...d, free: { ...f, w: Math.round((box[2] - box[0] + 2 * m) * 100) / 100, h: Math.round((box[3] - box[1] + 2 * m) * 100) / 100, items: f.items.map((v) => ({ ...v, x: v.x + m - box[0], y: v.y + m - box[1] })) } };
}

/** Whether a UK sign can take room round it: built signs, official drawings and library pictures. Free designs and other scripts have their own sizes. */
export const canGrow = (d: Doc) => d.country === 'uk' && d.uk.type !== 'free' && d.uk.type !== 'custom';

/**
 * A built sign grows to hold what has been put past its edge, as a blank one does: room is added on the
 * side that needs it, and anything added is shifted along when the room goes on the left or top.
 */
export function growBuilt(d: Doc, build: (d: Doc) => Built): Doc {
  const e = d.edits;
  if (!canGrow(d) || !e?.added.length || e.fixed) return d;
  const built = build(d);
  const gap = built.unit === 'sw' ? 2 : 30 / built.unitMm; // margin left clear beyond the farthest thing
  let l = 0, t = 0, r = 0, b = 0;
  for (const it of e.added) {
    const s = drawItem(it);
    l = Math.max(l, gap - (it.x - s.w / 2));
    t = Math.max(t, gap - (it.y - s.h / 2));
    r = Math.max(r, it.x + s.w / 2 + gap - built.w);
    b = Math.max(b, it.y + s.h / 2 + gap - built.h);
  }
  const round = (v: number) => (v < 0.01 ? 0 : Math.ceil(v * 100) / 100);
  [l, t, r, b] = [l, t, r, b].map(round);
  if (!l && !t && !r && !b) return d;
  const pad = e.pad ?? { l: 0, t: 0, r: 0, b: 0 };
  return { ...d, edits: { ...e, pad: { l: pad.l + l, t: pad.t + t, r: pad.r + r, b: pad.b + b }, added: e.added.map((it) => ({ ...it, x: it.x + l, y: it.y + t })) } };
}

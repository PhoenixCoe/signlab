/**
 * Boards on a free design. The design itself is the backing board; a board (a frame) is a plate on it with
 * its own face, border and corners, and things placed on it belong to it: they move with it, and it grows
 * to hold them. Several boards one below the next are how a sign with plates under it is drawn.
 */
import { drawItem, makeItem, newId } from '@/engine/free';
import type { Doc, FreeItem } from '@/engine/model';
import { isFreeDoc } from './fields';

export const framesOf = (d: Doc): FreeItem[] => (isFreeDoc(d) ? d.free.items.filter((v) => v.kind === 'frame') : []);
export const hasFrames = (d: Doc) => framesOf(d).length > 0;
export const kidsOf = (d: Doc, id: string): FreeItem[] => (isFreeDoc(d) ? d.free.items.filter((v) => v.parent === id) : []);

/** The least space between a sign and the edge of a backing board: 50 mm (TSM Chapter 7, 14.9.4). */
export const backingMargin = (unit: 'mm' | 'in') => (unit === 'in' ? 2 : 50);

/** Gap kept between things and the edge of their board, and between boards. */
export const gapOf = (unit: 'mm' | 'in') => (unit === 'in' ? 0.5 : 15);

export interface Region { x: number; y: number; w: number; h: number; /** Room kept clear inside the edge, as a board keeps it. */ margin?: number }
export const regionOf = (f: FreeItem, unit: 'mm' | 'in' = 'mm'): Region => ({ x: f.x - f.w / 2, y: f.y - f.h / 2, w: f.w, h: f.h, margin: f.strokeW + gapOf(unit) });
export const inside = (r: Region, x: number, y: number) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;

/** The room an item takes up once turned: [left, top, right, bottom]. */
export function reach(it: FreeItem): [number, number, number, number] {
  const { w, h } = drawItem(it);
  const a = (it.rot * Math.PI) / 180, c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a));
  const ex = (w * c + h * s) / 2, ey = (w * s + h * c) / 2;
  return [it.x - ex, it.y - ey, it.x + ex, it.y + ey];
}

/** The board a new thing should go on: the picked board, the board a picked thing is on, or the first board. */
export function targetFrame(d: Doc, sel: string[]): FreeItem | undefined {
  const frames = framesOf(d);
  if (!frames.length) return undefined;
  for (const k of [...sel].reverse()) {
    const it = d.free.items.find((v) => v.id === k);
    if (!it) continue;
    if (it.kind === 'frame') return it;
    const on = frames.find((f) => f.id === it.parent);
    if (on) return on;
  }
  return [...frames].sort((a, b) => a.y - b.y)[0];
}

/** The top-most board under a point, for something dropped there. */
export function frameAt(d: Doc, x: number, y: number): FreeItem | undefined {
  return [...framesOf(d)].reverse().find((f) => inside(regionOf(f), x, y));
}

/** Boards first, each followed by what is on it, so that nothing is ever hidden behind its own board. */
export function settle(items: FreeItem[]): FreeItem[] {
  const ids = new Set(items.filter((v) => v.kind === 'frame').map((v) => v.id));
  const out: FreeItem[] = [];
  for (const it of items) {
    if (it.parent && ids.has(it.parent)) continue;
    out.push(it);
    if (it.kind === 'frame') out.push(...items.filter((k) => k.parent === it.id));
  }
  return out;
}
/** The same for a list of keys from the bottom up. */
export function settleKeys(d: Doc, keys: string[]): string[] {
  if (!isFreeDoc(d) || !hasFrames(d)) return keys;
  const parent = new Map(d.free.items.filter((v) => v.parent).map((v) => [v.id, v.parent!]));
  const frames = new Set(framesOf(d).map((v) => v.id));
  const out: string[] = [];
  for (const k of keys) {
    const p = parent.get(k);
    if (p && frames.has(p) && keys.includes(p)) continue;
    out.push(k);
    if (frames.has(k)) out.push(...keys.filter((c) => parent.get(c) === k));
  }
  return out;
}

/** Puts a thing on a board, or back on the backing board. A thing that was not over the board goes to its middle. */
export function reparent(d: Doc, key: string, to: string): Doc {
  if (!isFreeDoc(d)) return d;
  const it = d.free.items.find((v) => v.id === key);
  const target = to ? d.free.items.find((v) => v.id === to && v.kind === 'frame') : undefined;
  if (!it || it.kind === 'frame' || (to && !target) || (it.parent ?? '') === to) return d;
  let x = it.x, y = it.y;
  if (target && !inside(regionOf(target), it.x, it.y)) { x = target.x; y = target.y; }
  const items = settle(d.free.items.map((v) => (v.id === key ? { ...v, parent: to || undefined, x, y } : v)));
  const order = d.edits?.order;
  return { ...d, free: { ...d.free, items }, ...(order ? { edits: { ...d.edits!, order: settleKeys({ ...d, free: { ...d.free, items } }, order) } } : {}) };
}

/** Boards made big enough for what is on them. */
export function growFrames(d: Doc): Doc {
  if (!isFreeDoc(d) || d.free.grow === false) return d;
  const f = d.free, gap = gapOf(f.unit);
  let changed = false;
  const items = f.items.map((it) => {
    if (it.kind !== 'frame') return it;
    const kids = f.items.filter((k) => k.parent === it.id);
    if (!kids.length) return it;
    const r = kids.map(reach), m = it.strokeW + gap;
    const l = Math.min(it.x - it.w / 2, Math.min(...r.map((v) => v[0])) - m), t = Math.min(it.y - it.h / 2, Math.min(...r.map((v) => v[1])) - m);
    const rt = Math.max(it.x + it.w / 2, Math.max(...r.map((v) => v[2])) + m), b = Math.max(it.y + it.h / 2, Math.max(...r.map((v) => v[3])) + m);
    const round = (v: number) => Math.round(v * 100) / 100;
    const next = { ...it, x: round((l + rt) / 2), y: round((t + b) / 2), w: round(rt - l), h: round(b - t) };
    if (next.x === it.x && next.y === it.y && next.w === it.w && next.h === it.h) return it;
    changed = true;
    return next;
  });
  return changed ? { ...d, free: { ...f, items } } : d;
}

/** A board cut or stretched to hold what is on it, with an even margin. */
export function fitBoard(d: Doc, id: string): Doc {
  if (!isFreeDoc(d)) return d;
  const f = d.free, fr = f.items.find((v) => v.id === id && v.kind === 'frame');
  const kids = f.items.filter((k) => k.parent === id);
  if (!fr || !kids.length) return d;
  const r = kids.map(reach), m = fr.strokeW + gapOf(f.unit);
  const l = Math.min(...r.map((v) => v[0])) - m, t = Math.min(...r.map((v) => v[1])) - m, rt = Math.max(...r.map((v) => v[2])) + m, b = Math.max(...r.map((v) => v[3])) + m;
  const round = (v: number) => Math.round(v * 100) / 100;
  return { ...d, free: { ...f, items: f.items.map((v) => (v.id === id ? { ...v, x: round((l + rt) / 2), y: round((t + b) / 2), w: round(rt - l), h: round(b - t) } : v)) } };
}

/**
 * Another board below the lowest one, the way a plate hangs below a sign. The first time, what is on the
 * sign becomes the first board, and the design behind it turns into a plain backing board.
 */
export function boardBelow(d: Doc): { doc: Doc; id: string } {
  if (!isFreeDoc(d)) return { doc: d, id: '' };
  const f = d.free, gap = gapOf(f.unit);
  let items = f.items;
  let rest = { bg: f.bg, border: f.border, borderW: f.borderW, radius: f.radius };
  if (!framesOf(d).length) {
    const first = makeItem(f, { kind: 'frame', x: f.w / 2, y: f.h / 2, w: f.w, h: f.h, fill: f.bg, stroke: f.border, strokeW: f.borderW, radius: f.radius, shape: 'rect' });
    items = settle([first, ...items.map((v) => ({ ...v, parent: first.id }))]);
    rest = { bg: '', border: '', borderW: 0, radius: 0 };
  }
  const frames = items.filter((v) => v.kind === 'frame');
  const last = frames.reduce((a, b) => (b.y + b.h / 2 > a.y + a.h / 2 ? b : a));
  const h = Math.round(last.h * 0.4 * 100) / 100, w = Math.round(last.w * 0.6 * 100) / 100;
  const plate: FreeItem = {
    ...last, id: newId(), parent: undefined, w, h, x: last.x, y: Math.round((last.y + last.h / 2 + gap + h / 2) * 100) / 100,
  };
  const ink = last.fill.toLowerCase() === '#ffffff' || !last.fill ? '#000000' : '#ffffff';
  const words = makeItem({ w, h, unit: f.unit, bg: last.fill }, { kind: 'text', text: 'Text', fill: ink, font: items.find((v) => v.kind === 'text')?.font ?? 'transport-medium', x: plate.x, y: plate.y, h: Math.round(h * 0.3 * 100) / 100, parent: plate.id });
  const doc: Doc = { ...d, free: { ...f, ...rest, items: [...items, plate, words] } };
  return { doc, id: plate.id };
}

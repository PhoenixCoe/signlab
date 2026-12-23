/** Putting a new thing on a sign, at a size and colour that suit what is already there. */
import { UK_SCHEMES } from '@/engine/colors';
import { CUSTOM_SCHEMES } from '@/engine/custom';
import { drawItem, makeItem, signWidth } from '@/engine/free';
import type { Built } from '@/engine/layout';
import { noEdits, roadOf, type Doc, type FreeItem, type FreeShape } from '@/engine/model';
import { isOfficialRow } from '@/engine/official';
import { entryById } from '@/engine/picture';
import { isFreeDoc, typeOf } from './fields';
import { settle, type Region } from './frames';

export interface Spec { kind: FreeItem['kind'] | 'frame'; glyph?: string; sign?: string; shape?: FreeShape; line?: boolean; src?: string; ratio?: number }

/** The colour and lettering the sign already uses, and the capital height of its legend. */
export function lettering(d: Doc, built: Built): { ink: string; font: string; cap: number } {
  const type = typeOf(d);
  const short = Math.min(built.w, built.h);
  const plain = { ink: '#000000', font: d.country === 'us' ? 'fhwa-d' : 'transport-heavy', cap: built.unit === 'in' ? Math.max(1, Math.round(short * 0.56) / 4) : Math.max(1, Math.round(short * 0.14)) };
  if (d.picture || type === 'official') return plain;
  if (type === 'free') return { ...plain, ink: d.free.bg.toLowerCase() === '#ffffff' || !d.free.bg ? '#000000' : '#ffffff', font: d.country === 'us' ? 'fhwa-d' : 'transport-medium' };
  if (type === 'custom') return { ink: CUSTOM_SCHEMES[d.custom.scheme]?.fg ?? '#000000', font: 'transport-medium', cap: 5.6 };
  if (d.country === 'us') {
    const dark = type === 'speed' || type === 'regulatory' || type === 'warning';
    return { ink: dark ? '#000000' : '#ffffff', font: 'fhwa-em', cap: built.facts?.capHeight ?? plain.cap };
  }
  const scheme = UK_SCHEMES[roadOf(d.uk)];
  return { ink: roadOf(d.uk) === 'pedestrian' ? d.uk.walking.fg : scheme.fg, font: scheme.font, cap: 5.6 };
}

export function makeAdded(d: Doc, built: Built, spec: Spec, at?: { x: number; y: number }): FreeItem {
  const { ink, font, cap } = lettering(d, built);
  const board = { w: built.w, h: built.h, unit: built.unit === 'in' ? ('in' as const) : ('mm' as const), bg: ink === '#000000' ? '#ffffff' : '#000000' };
  const rules = !isFreeDoc(d);
  const place = at ? { x: Math.round(at.x * 100) / 100, y: Math.round(at.y * 100) / 100 } : {};
  const colour = { fill: ink, ...place };
  if (spec.kind === 'text') return makeItem(board, { kind: 'text', text: 'Text', font, ...(rules ? { h: cap } : {}), ...colour });
  if (spec.kind === 'arrow') return makeItem(board, { kind: 'arrow', glyph: spec.glyph, ...(rules ? { h: round(cap * 1.5) } : {}), ...colour });
  if (spec.kind === 'symbol') return makeItem(board, { kind: 'symbol', glyph: spec.glyph, ...(rules ? { h: round(cap * 1.4) } : {}), ...colour });
  if (spec.kind === 'sign') {
    const e = entryById(spec.sign!);
    const wide = e ? e[5] / e[6] : 1;
    // As tall as two tiles of lettering on a direction sign; a third of the board otherwise.
    const tall = d.picture || typeOf(d) === 'official' || isFreeDoc(d) ? Math.min(built.h, built.w) * 0.35 : cap * 2.8;
    const w = isFreeDoc(d) && built.unit === 'mm' && (e && isOfficialRow(e[0], e[2])) ? Math.min(signWidth(spec.sign!), built.w * 0.6) : tall * wide;
    return makeItem(board, { kind: 'sign', sign: spec.sign!, ...place, w: round(w), h: round(w / wide) });
  }
  if (spec.kind === 'image') {
    const ratio = spec.ratio && spec.ratio > 0 ? spec.ratio : 1;
    const w = round(Math.min(built.w, built.h * ratio) * 0.4);
    return makeItem(board, { kind: 'image', src: spec.src ?? '', ...place, w, h: round(w / ratio) });
  }
  const made = makeItem(board, { kind: 'shape', shape: spec.shape ?? 'rect', ...colour });
  return spec.line ? { ...made, h: round(Math.max(built.unit === 'in' ? 0.25 : 0.5, Math.min(built.w, built.h) * 0.02)) } : made;
}
const round = (v: number) => Math.round(v * 4) / 4;

/** The clear spot nearest the middle of the sign, so that a new thing does not cover what is there. */
export function clearSpot(d: Doc, built: Built, item: FreeItem, region?: Region): FreeItem {
  const R = region ?? { x: 0, y: 0, w: built.w, h: built.h };
  const size = drawItem(item);
  const taken = [
    ...built.parts.map((p) => p.box),
    ...[...(d.edits?.added ?? []), ...(isFreeDoc(d) ? d.free.items : [])].map((v) => { const s = drawItem(v); return { x: v.x - s.w / 2, y: v.y - s.h / 2, w: s.w, h: s.h }; }),
  // A box as big as most of the sign is its face or border, not something to keep clear of.
  ].filter((b) => b.w * b.h < R.w * R.h * 0.6 && b.x < R.x + R.w && b.x + b.w > R.x && b.y < R.y + R.h && b.y + b.h > R.y);
  const edge = Math.max(Math.min(R.w, R.h) * 0.04, R.margin ?? 0), gap = Math.min(R.w, R.h) * 0.02;
  const steps = 24;
  let best: { x: number; y: number; d: number } | null = null;
  for (let i = 0; i <= steps; i++) {
    for (let j = 0; j <= steps; j++) {
      const x = R.x + edge + size.w / 2 + ((R.w - 2 * edge - size.w) * i) / steps;
      const y = R.y + edge + size.h / 2 + ((R.h - 2 * edge - size.h) * j) / steps;
      const clear = taken.every((b) => x + size.w / 2 + gap <= b.x || x - size.w / 2 - gap >= b.x + b.w || y + size.h / 2 + gap <= b.y || y - size.h / 2 - gap >= b.y + b.h);
      const d2 = (x - R.x - R.w / 2) ** 2 + (y - R.y - R.h / 2) ** 2;
      if (clear && (!best || d2 < best.d)) best = { x, y, d: d2 };
    }
  }
  if (best) return { ...item, x: Math.round(best.x), y: Math.round(best.y) };
  // No room left on a blank sign that grows: hang the new thing below the lowest one, and the sign grows to hold it.
  if (isFreeDoc(d) && d.free.grow !== false && taken.length) {
    const low = Math.max(...taken.map((b) => b.y + b.h));
    return { ...item, x: Math.round(R.x + R.w / 2), y: Math.round(low + gap * 2 + size.h / 2) };
  }
  return item;
}

export function addItem(d: Doc, item: FreeItem): Doc {
  if (isFreeDoc(d)) return { ...d, free: { ...d.free, items: item.parent ? settle([...d.free.items, item]) : [...d.free.items, item] } };
  const edits = { ...noEdits(), ...d.edits };
  return { ...d, edits: { ...edits, added: [...edits.added, item] } };
}

/** Symbols lifted from the DfT sign images, measured in stroke widths (tools/build_symbols.py). */
import data from '../data/symbols.json';
import { num } from './geom';
import type { Node } from './scene';

export type SymbolId = keyof typeof data;
/** Which way each symbol faces as drawn; the pedestrian, cycle and lorry turn to face the way the sign points. */
const FACES: Partial<Record<SymbolId, -1 | 0 | 1>> = { lorry: 1, walker: -1, parking: 0, cycle: -1, bus: 1, tram: 0, horse: 1, ferry: 0 };
type Entry = { w: number; h: number; d: string; ox?: number; oy?: number; label?: string; group?: string };
const DATA = data as unknown as Record<SymbolId, Entry>;
const LABELS: Partial<Record<SymbolId, string>> = { lorry: 'Lorry', walker: 'Walker', cycle: 'Cycle', parking: 'Parking' };
/** Every route symbol, grouped for the panel: facilities, camping and picnic, travel. */
export const SYMBOL_LIST: { id: SymbolId; label: string; group: string }[] = (Object.keys(DATA) as SymbolId[]).map((id) => ({
  id, label: DATA[id].label ?? LABELS[id] ?? id, group: DATA[id].group ?? 'Travel',
}));

export const symbolSize = (id: SymbolId) => ({ w: DATA[id].w, h: DATA[id].h });

/** The symbol with its top left corner at (x, y). `facing` is -1 for left, 1 for right. */
export function symbolNode(id: SymbolId, x: number, y: number, fill: string, facing: -1 | 0 | 1 = 0): Node {
  const face = FACES[id] ?? 0, e = DATA[id], ox = e.ox ?? 0, oy = e.oy ?? 0;
  const flip = face !== 0 && facing !== 0 && facing !== face;
  const tf = flip ? `matrix(-1 0 0 1 ${num(x + e.w + ox)} ${num(y - oy)})` : `translate(${num(x - ox)} ${num(y - oy)})`;
  return { k: 'path', d: e.d, fill, tf, rule: 'evenodd' };
}

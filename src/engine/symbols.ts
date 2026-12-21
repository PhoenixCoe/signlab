/** Symbols lifted from the DfT sign images, measured in stroke widths (tools/build_symbols.py). */
import data from '../data/symbols.json';
import { num } from './geom';
import type { Node } from './scene';

export type SymbolId = keyof typeof data;
/** Which way each symbol faces as drawn; the pedestrian, cycle and lorry turn to face the way the sign points. */
const FACES: Record<SymbolId, -1 | 0 | 1> = { lorry: 1, walker: -1, parking: 0, cycle: -1 };

export const symbolSize = (id: SymbolId) => ({ w: data[id].w, h: data[id].h });

/** The symbol with its top left corner at (x, y). `facing` is -1 for left, 1 for right. */
export function symbolNode(id: SymbolId, x: number, y: number, fill: string, facing: -1 | 0 | 1 = 0): Node {
  const flip = FACES[id] !== 0 && facing !== 0 && facing !== FACES[id];
  const tf = flip ? `matrix(-1 0 0 1 ${num(x + data[id].w)} ${num(y)})` : `translate(${num(x)} ${num(y)})`;
  return { k: 'path', d: data[id].d, fill, tf, rule: 'evenodd' };
}

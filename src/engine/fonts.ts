import { num } from './geom';
import type { Node } from './scene';

export type FontId = 'transport-medium' | 'transport-heavy' | 'motorway' | 'motorway-temporary'
  | 'fhwa-b' | 'fhwa-c' | 'fhwa-d' | 'fhwa-e' | 'fhwa-eem' | 'fhwa-em' | 'fhwa-f';
export type Glyph = [number, string, [number, number, number, number] | null];
export interface Atlas { id: string; label: string; unit: string; cap: number; x: number; source: string; glyphs: Record<string, Glyph> }

/** The alphabets shipped with SignLab (see builtin.ts), and any the user loads over the top of them. */
const SHIPPED: Partial<Record<FontId, Atlas>> = {};
const MINE: Partial<Record<FontId, Atlas>> = {};
export function registerShipped(id: FontId, atlas: Atlas) { SHIPPED[id] = atlas; }
export function registerAtlas(id: FontId, atlas: Atlas) { MINE[id] = atlas; }
export function unregisterAtlas(id: FontId) { delete MINE[id]; }
export const isReplaced = (id: FontId) => !!MINE[id];
export function atlasFor(id: FontId): Atlas {
  const a = MINE[id] ?? SHIPPED[id] ?? SHIPPED['transport-heavy'];
  if (!a) throw new Error('The sign alphabets have not been loaded yet.');
  return a;
}

const ALIAS: Record<string, string> = { '’': "'", '‘': "'", '–': '-', '—': '-', '−': '-', '“': '"', '”': '"', '\u00a0': ' ' };

export interface Run { w: number; missing: string[]; draw: (x: number, baseline: number) => Node }
export interface RunOpts { space?: number; tracking?: number }

const isUk = (id: FontId) => id.startsWith('transport') || id.startsWith('motorway');

/**
 * The glyph for a character, looking further afield when the chosen alphabet lacks it, so that nothing
 * typed is silently lost. A borrowed glyph is scaled to the chosen alphabet's capital height.
 */
export function glyphFor(fontId: FontId, c: string): { g: Glyph; k: number } | null {
  const font = atlasFor(fontId);
  const own = font.glyphs[c];
  if (own) return { g: own, k: 1 };
  const others: FontId[] = isUk(fontId) ? ['transport-medium', 'transport-heavy', 'fhwa-d'] : ['fhwa-em', 'fhwa-d', 'transport-medium'];
  for (const id of others) {
    const a = SHIPPED[id];
    const g = a?.glyphs[c];
    if (a && g) return { g, k: font.cap / a.cap };
  }
  return null;
}

/**
 * Lay a string out on the official tile widths.
 * k converts glyph units to design units (UK: sw/100, US: capHeight/1000).
 */
export function run(fontId: FontId, text: string, k: number, fill: string, opts: RunOpts = {}): Run {
  const font = atlasFor(fontId);
  const uk = isUk(fontId);
  const space = opts.space ?? (uk ? 250 : font.glyphs[' ']?.[0] ?? 600);
  const tracking = opts.tracking ?? 0;
  // The permanent motorway alphabet draws "Toll" (as in M6 Toll) as a single tile.
  const typed = fontId === 'motorway' && font.glyphs['\ue000'] ? text.replace(/\bToll\b/g, '\ue000') : text;
  const chars = [...typed.normalize('NFC')].map((c) => ALIAS[c] ?? c);
  const parts: { ox: number; d: string; k: number }[] = [];
  const missing: string[] = [];
  let x = 0;
  chars.forEach((c, i) => {
    if (c === ' ') { x += space; return; }
    const found = glyphFor(fontId, c);
    if (!found) { missing.push(c); x += space; return; }
    const [adv, d] = found.g;
    if (d) parts.push({ ox: x, d, k: found.k });
    x += adv * found.k + tracking;
    // Transport Medium/Heavy: half a stroke width after an apostrophe before an ascender.
    if (uk && c === "'" && 'bhkl'.includes(chars[i + 1] ?? '')) x += 50;
  });
  if (tracking && x) x -= tracking;
  return {
    w: x * k,
    missing,
    draw: (ox, baseline) => ({
      k: 'group',
      ink: true,
      tf: `translate(${num(ox)} ${num(baseline)}) scale(${+k.toFixed(6)})`,
      nodes: parts.map((p) => ({
        k: 'path' as const, d: p.d, fill,
        tf: p.ox || p.k !== 1 ? `translate(${num(p.ox)} 0)${p.k !== 1 ? ` scale(${+p.k.toFixed(5)})` : ''}` : undefined,
      })),
    }),
  };
}

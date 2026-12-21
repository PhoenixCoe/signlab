import th from '../data/fonts/transport-heavy.json';
import fb from '../data/fonts/fhwa-b.json';
import fc from '../data/fonts/fhwa-c.json';
import fd from '../data/fonts/fhwa-d.json';
import fe from '../data/fonts/fhwa-e.json';
import fem from '../data/fonts/fhwa-em.json';
import ff from '../data/fonts/fhwa-f.json';
import { num } from './geom';
import type { Node } from './scene';

export type FontId = 'transport-medium' | 'transport-heavy' | 'motorway' | 'fhwa-b' | 'fhwa-c' | 'fhwa-d' | 'fhwa-e' | 'fhwa-em' | 'fhwa-f';
type Glyph = [number, string, [number, number, number, number] | null];
export interface Atlas { id: string; label: string; unit: string; cap: number; x: number; source: string; glyphs: Record<string, Glyph> }

/**
 * Alphabets available to the layout engine. Transport Medium is not shipped with SignLab;
 * it is registered at run time from a font file the user supplies (see ttfAtlas.ts).
 */
const ATLASES: Partial<Record<FontId, Atlas>> = {
  'transport-heavy': th as unknown as Atlas, 'fhwa-b': fb as unknown as Atlas, 'fhwa-c': fc as unknown as Atlas,
  'fhwa-d': fd as unknown as Atlas, 'fhwa-e': fe as unknown as Atlas, 'fhwa-em': fem as unknown as Atlas, 'fhwa-f': ff as unknown as Atlas,
};
export function registerAtlas(id: FontId, atlas: Atlas) { ATLASES[id] = atlas; }
export function unregisterAtlas(id: FontId) { if (id === 'transport-medium' || id === 'motorway') delete ATLASES[id]; }
export const hasAtlas = (id: FontId) => !!ATLASES[id];
/** The alphabet to draw with; Transport Heavy stands in when Medium has not been supplied (the audit flags it). */
export const atlasFor = (id: FontId): Atlas => ATLASES[id] ?? ATLASES['transport-heavy']!;

const ALIAS: Record<string, string> = { '’': "'", '‘': "'", '–': '-', '—': '-', '−': '-', '“': '"', '”': '"', '\u00a0': ' ' };

export interface Run { w: number; missing: string[]; draw: (x: number, baseline: number) => Node }
export interface RunOpts { space?: number; tracking?: number; kind?: 'uk' | 'us' }

/**
 * Lay a string out on the official tile widths.
 * k converts glyph units to design units (UK: sw/100, US: capHeight/1000).
 */
export function run(fontId: FontId, text: string, k: number, fill: string, opts: RunOpts = {}): Run {
  const font = atlasFor(fontId);
  const uk = fontId.startsWith('transport') || fontId === 'motorway';
  const space = opts.space ?? (uk ? 250 : font.glyphs[' ']?.[0] ?? 600);
  const tracking = opts.tracking ?? 0;
  const chars = [...text.normalize('NFC')].map((c) => ALIAS[c] ?? c);
  const parts: { ox: number; d: string }[] = [];
  const missing: string[] = [];
  let x = 0;
  chars.forEach((c, i) => {
    if (c === ' ') { x += space; return; }
    const g = font.glyphs[c];
    if (!g) { missing.push(c); x += space; return; }
    if (g[1]) parts.push({ ox: x, d: g[1] });
    x += g[0] + tracking;
    // Transport Medium/Heavy: half a stroke width after an apostrophe before an ascender.
    if (uk && c === "'" && 'bhkl'.includes(chars[i + 1] ?? '')) x += 50;
  });
  if (tracking && x) x -= tracking;
  return {
    w: x * k,
    missing,
    draw: (ox, baseline) => ({
      k: 'group',
      tf: `translate(${num(ox)} ${num(baseline)}) scale(${+k.toFixed(6)})`,
      nodes: parts.map((p) => ({ k: 'path' as const, d: p.d, fill, tf: p.ox ? `translate(${num(p.ox)} 0)` : undefined })),
    }),
  };
}

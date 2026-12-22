/**
 * Lettering in a font the user supplies (or a bundled script font), shaped with HarfBuzz so that
 * Arabic, Devanagari, CJK and other scripts join and reorder correctly. Everything becomes outlines.
 */
import * as hb from 'harfbuzzjs';
import { num } from './geom';
import type { Node } from './scene';
import { STEM_LETTERS, strokeWidthOf } from './stem';
import { toSfnt } from './ttfAtlas';

interface Loaded { name: string; font: hb.Font; upem: number; cap: number; stem?: number }
const fonts = new Map<string, Loaded>();

export const hasShapingFont = (key: string) => fonts.has(key);
/** The thickness of a loaded font's strokes as a share of its capital height; null if it is not loaded or has none of the letters. */
export function fontStem(key: string): number | null {
  const f = fonts.get(key);
  if (!f) return null;
  if (f.stem === undefined) {
    const paths = [...STEM_LETTERS].map((c) => { const g = f.font.glyph(c.codePointAt(0)!); return g ? f.font.glyphToPath(g) : ''; }).filter(Boolean);
    f.stem = paths.length ? strokeWidthOf(paths) / f.cap : 0;
  }
  return f.stem || null;
}
export const shapingFonts = () => [...fonts].map(([key, f]) => ({ key, name: f.name }));

/** Capital height from the OS/2 table, else from the letter H, else 0.7 of the em. */
function capHeight(face: hb.Face, font: hb.Font): number {
  const os2 = face.referenceTable('OS/2');
  if (os2 && os2.length >= 90 && ((os2[0] << 8) | os2[1]) >= 2) {
    const v = (os2[88] << 8) | os2[89];
    if (v > 0 && v < face.upem) return v;
  }
  const h = font.glyph(72);
  const ext = h === undefined ? undefined : font.glyphExtents(h);
  return ext?.yBearing || Math.round(face.upem * 0.7);
}

export async function registerShapingFont(key: string, name: string, buffer: ArrayBuffer) {
  const face = new hb.Face(new hb.Blob(await toSfnt(buffer)));
  const font = new hb.Font(face);
  if (!face.collectUnicodes().length) throw new Error('This file has no characters that can be read as a font.');
  fonts.set(key, { name, font, upem: face.upem, cap: capHeight(face, font) });
}

export interface Shaped {
  w: number;
  /** Ink above and below the baseline, in design units. */
  ascent: number;
  descent: number;
  missing: string[];
  draw: (x: number, baseline: number) => Node;
}

/**
 * Shape `text` so that the font's capitals are `cap` design units tall. `grow` thickens every stroke by that
 * many design units (an outline of the same colour round the letters), and each letter's tile is widened by
 * the same amount so that the gaps between letters stay as the font's designer set them.
 */
export function shaped(key: string, text: string, cap: number, fill: string, grow = 0): Shaped | null {
  const f = fonts.get(key);
  if (!f) return null;
  const buffer = new hb.Buffer();
  buffer.addText(text);
  buffer.guessSegmentProperties();
  hb.shape(f.font, buffer);
  const infos = buffer.getGlyphInfos();
  const positions = buffer.getGlyphPositions();
  const k = cap / f.cap;
  const g2 = grow > 0 ? grow / k : 0;
  const paths: { d: string; x: number; y: number }[] = [];
  const missing: string[] = [];
  let x = 0, top = 0, bottom = 0;
  infos.forEach((g, i) => {
    const p = positions[i];
    if (g.codepoint === 0) missing.push(text.slice(g.cluster, g.cluster + 1));
    const d = f.font.glyphToPath(g.codepoint);
    if (d) paths.push({ d, x: x + p.xOffset + g2 / 2, y: p.yOffset });
    const e = f.font.glyphExtents(g.codepoint);
    if (e && d) {
      top = Math.max(top, p.yOffset + e.yBearing + g2 / 2);
      bottom = Math.min(bottom, p.yOffset + e.yBearing + e.height - g2 / 2);
    }
    x += p.xAdvance + g2;
  });
  return {
    w: x * k,
    ascent: top * k,
    descent: -bottom * k,
    missing,
    draw: (ox, baseline) => ({
      k: 'group',
      ink: true,
      tf: `translate(${num(ox)} ${num(baseline)}) scale(${+k.toFixed(7)} ${+(-k).toFixed(7)})`,
      nodes: paths.map((p) => ({ k: 'path' as const, d: p.d, fill, tf: p.x || p.y ? `translate(${num(p.x)} ${num(p.y)})` : undefined, ...(g2 ? { stroke: fill, sw: g2, under: true, miter: true } : {}) })),
    }),
  };
}

/** Arrows and route symbols that can be dropped onto a sign. */
import { num, poly, rotatePts, type Pt } from './geom';
import shapes from '../data/us-shapes.json';
import { arrowPts } from './uk-common';
import official from '../data/uk-arrows.json';

/** Arrows lifted straight from the DfT artwork: the U-turn of diagram 614 and the roundabout U-turn of diagram 2510. */
const OFFICIAL = official as unknown as Record<string, { d: string; x: number; y: number; w: number; h: number }>;

/** The arrow the MUTCD's guide signs use, from the FHWA D-series sheet (9 by 6). */
const FHWA = (shapes as unknown as { D1_1: { width: number; height: number; paths: { d: string }[] } }).D1_1;
export const US_ARROW_STYLES: [string, string][] = [
  ['us-up', 'Up'], ['us-left', 'Left'], ['us-right', 'Right'], ['us-down', 'Down'], ['us-up-left', 'Slanted, up left'], ['us-up-right', 'Slanted, up right'],
];
const US_ANGLE: Record<string, number> = { 'us-left': 0, 'us-up-left': 45, 'us-up': 90, 'us-up-right': 135, 'us-right': 180, 'us-down': 270 };
/** The arrows a sign may carry: the TSRGD set for a UK sign, the MUTCD set for a US one. */
export const arrowsFor = (country: 'uk' | 'us'): [string, string][] => (country === 'us' ? US_ARROW_STYLES : UK_ARROW_STYLES);
/** All of them, for naming an arrow already on a sign. */
const UK_ARROW_STYLES: [string, string][] = [
  ['ahead', 'Straight ahead'], ['left', 'Left'], ['right', 'Right'], ['down', 'Down'],
  ['up-left', 'Slanted, up left'], ['up-right', 'Slanted, up right'], ['turn', 'U-turn'], ['mini', 'U-turn at a roundabout'],
];
export const ARROW_STYLES: [string, string][] = [...UK_ARROW_STYLES, ...US_ARROW_STYLES];
const ANGLES: Record<string, number> = { ahead: 0, left: -90, right: 90, down: 180, 'up-left': -45, 'up-right': 45 };

/**
 * One arrow `size` long, centred on the origin: the standard arrow of Figure 4-4 for the straight ones.
 * `d` is path data and `scale` what it has to be multiplied by.
 */
export function arrowGlyph(style: string, size: number): { w: number; h: number; d: string; tf?: string } {
  if (style in US_ANGLE) {
    const k = size / FHWA.width, a = (US_ANGLE[style] * Math.PI) / 180, h = FHWA.height * k;
    return {
      w: Math.abs(size * Math.cos(a)) + Math.abs(h * Math.sin(a)), h: Math.abs(size * Math.sin(a)) + Math.abs(h * Math.cos(a)),
      d: FHWA.paths.map((p) => p.d).join(''), tf: `rotate(${US_ANGLE[style]}) scale(${+k.toFixed(6)}) translate(${-FHWA.width / 2} ${-FHWA.height / 2})`,
    };
  }
  const art = OFFICIAL[style];
  if (art) {
    const k = size / Math.max(art.w, art.h);
    return { w: art.w * k, h: art.h * k, d: art.d, tf: `scale(${+k.toFixed(6)}) translate(${+(-(art.x + art.w / 2)).toFixed(2)} ${+(-(art.y + art.h / 2)).toFixed(2)})` };
  }
  const k = size / 16;
  const pts = rotatePts(arrowPts(16).map(([x, y]) => [x * k, (y - 8) * k] as Pt), ANGLES[style] ?? 0);
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const mx = (Math.min(...xs) + Math.max(...xs)) / 2, my = (Math.min(...ys) + Math.max(...ys)) / 2;
  const centred = pts.map(([x, y]) => [+num(x - mx), +num(y - my)] as Pt);
  return { w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys), d: poly(centred) };
}

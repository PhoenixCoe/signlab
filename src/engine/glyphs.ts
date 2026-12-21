/** Arrows and route symbols that can be dropped onto a sign. */
import { num, poly, rotatePts, type Pt } from './geom';
import { arrowPts } from './uk-common';

export const ARROW_STYLES: [string, string][] = [
  ['ahead', 'Straight ahead'], ['left', 'Left'], ['right', 'Right'], ['down', 'Down'],
  ['up-left', 'Slanted, up left'], ['up-right', 'Slanted, up right'], ['turn', 'Turn right'], ['mini', 'Mini roundabout'],
];
const ANGLES: Record<string, number> = { ahead: 0, left: -90, right: 90, down: 180, 'up-left': -45, 'up-right': 45 };
const DRAWN: Record<string, string> = {
  turn: 'M30 94V40C30 20 40 10 56 10S82 20 82 40V52H94L72 80 50 52H62V40C62 33 60 30 56 30S50 33 50 40V94Z',
  mini: 'M38 94V68A26 26 0 1 1 62 68V94ZM50 32A12 12 0 1 0 50 56 12 12 0 1 0 50 32Z',
};

/**
 * One arrow `size` long, centred on the origin: the standard arrow of Figure 4-4 for the straight ones.
 * `d` is path data and `scale` what it has to be multiplied by.
 */
export function arrowGlyph(style: string, size: number): { w: number; h: number; d: string; tf?: string } {
  const drawn = DRAWN[style];
  if (drawn) return { w: size, h: size, d: drawn, tf: `scale(${+(size / 100).toFixed(5)}) translate(-50 -50)` };
  const k = size / 16;
  const pts = rotatePts(arrowPts(16).map(([x, y]) => [x * k, (y - 8) * k] as Pt), ANGLES[style] ?? 0);
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const mx = (Math.min(...xs) + Math.max(...xs)) / 2, my = (Math.min(...ys) + Math.max(...ys)) / 2;
  const centred = pts.map(([x, y]) => [+num(x - mx), +num(y - my)] as Pt);
  return { w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys), d: poly(centred) };
}

import { atlasFor, type FontId } from './fonts';
/**
 * How thick the strokes of a font are, as a share of its capital height, from the outlines alone:
 * for a stroke of width t and length L the area is about t * L and the outline about 2 * L, so t is twice
 * the area over the outline. Holes wind the other way and take their area off. It is only used to compare
 * one alphabet with another, so the same rough rule is applied to both.
 */
const NUMBER = /-?\d*\.?\d+(?:e-?\d+)?/gi;

/** Twice the area over the length of the outline, for absolute M, L, Q, C and Z path data. */
export function strokeWidthOf(paths: string[]): number {
  let area = 0, length = 0;
  for (const d of paths) {
    let contour: number[][] = [];
    const close = () => {
      for (let i = 0; i < contour.length; i++) {
        const [x1, y1] = contour[i], [x2, y2] = contour[(i + 1) % contour.length];
        area += (x1 * y2 - x2 * y1) / 2;
        length += Math.hypot(x2 - x1, y2 - y1);
      }
      contour = [];
    };
    for (const [, cmd, args] of d.matchAll(/([MLQCZ])([^MLQCZ]*)/g)) {
      const v = (args.match(NUMBER) ?? []).map(Number);
      const last = contour[contour.length - 1];
      if (cmd === 'M') { if (contour.length) close(); contour = [[v[0], v[1]]]; }
      else if (cmd === 'L') contour.push([v[0], v[1]]);
      else if (cmd === 'Q' && last) {
        for (let i = 1; i <= 8; i++) {
          const t = i / 8, a = (1 - t) ** 2, b = 2 * (1 - t) * t, c = t * t;
          contour.push([a * last[0] + b * v[0] + c * v[2], a * last[1] + b * v[1] + c * v[3]]);
        }
      } else if (cmd === 'C' && last) {
        for (let i = 1; i <= 8; i++) {
          const t = i / 8, a = (1 - t) ** 3, b = 3 * (1 - t) ** 2 * t, c = 3 * (1 - t) * t * t, e = t ** 3;
          contour.push([a * last[0] + b * v[0] + c * v[2] + e * v[4], a * last[1] + b * v[1] + c * v[3] + e * v[5]]);
        }
      } else if (cmd === 'Z') close();
    }
    if (contour.length) close();
  }
  return length ? (2 * Math.abs(area)) / length : 0;
}

/** The letters that are measured: the capitals and small letters the Transport alphabet has. */
export const STEM_LETTERS = 'ABDEGHIKMNOPQRSTUVWXYZabdeghikmnopqrstuvwxyz';

const atlasStems = new WeakMap<object, number>();
/** The same measure for one of the layout alphabets, as a share of its capital height. */
export function atlasStem(id: FontId): number {
  const a = atlasFor(id);
  let v = atlasStems.get(a);
  if (v === undefined) {
    const paths = [...STEM_LETTERS].map((c) => a.glyphs[c]?.[1] ?? '').filter(Boolean);
    v = paths.length ? strokeWidthOf(paths) / a.cap : 0;
    atlasStems.set(a, v);
  }
  return v;
}

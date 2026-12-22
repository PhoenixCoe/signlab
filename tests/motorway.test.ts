import { describe, expect, it } from 'vitest';
import { build } from '../src/engine/layout';
import { arm, defaultDoc, type Doc } from '../src/engine/model';
import { gsj } from '../src/engine/uk';
import { showsSecond } from '../src/engine/uk-common';

const make = (arrow: 'left' | 'right', name: string, alt = '', route = 'R2'): Doc => {
  const d = defaultDoc();
  d.uk.type = 'motorway';
  d.uk.status = 'motorway';
  if (alt) d.uk.lang = 'other';
  d.uk.motorway = { junction: '2', arm: arm(name, route, 'primary', alt), distance: '¾', arrow };
  return d;
};

/** The nearest the lettering comes to the route symbol, in stroke widths, by sampling both outlines. */
function clearance(d: Doc): number {
  const built = build(d, true);
  const sym = built.parts.find((p) => p.key === 'map')!.box;
  const GSJ = gsj(-sym.h); // the symbol as drawn: its stem is as tall as the sign needs
  const minX = Math.min(...GSJ.pts.map((p) => p[0])), minY = Math.min(...GSJ.pts.map((p) => p[1]));
  const right = d.uk.motorway.arrow === 'right';
  const at = (p: number[]) => [right ? sym.x + sym.w - (p[0] - minX) : sym.x + (p[0] - minX), sym.y + (p[1] - minY)];
  const edge: number[][] = [];
  GSJ.pts.forEach((p, i) => {
    const q = GSJ.pts[(i + 1) % GSJ.pts.length];
    for (let k = 0; k < 20; k++) edge.push(at([p[0] + ((q[0] - p[0]) * k) / 20, p[1] + ((q[1] - p[1]) * k) / 20]));
  });
  let least = Infinity;
  for (const t of built.tiles.filter((v) => v.field === 'motorway.arm' && v.w > 0)) {
    for (const [x, y] of edge) {
      const dx = Math.max(t.x - x, 0, x - (t.x + t.w)), dy = Math.max(t.y - y, 0, y - (t.y + t.h));
      least = Math.min(least, Math.hypot(dx, dy));
    }
  }
  return least;
}

describe('motorway advance sign', () => {
  it('keeps the lettering clear of the symbol (2.5 sw sideways, 1.5 above) on a right-hand exit, whatever the line lengths', () => {
    expect(clearance(make('right', 'Revkoniko', 'Revkoniko'))).toBeGreaterThanOrEqual(2);
    expect(clearance(make('right', 'Dudley', '', 'A461'))).toBeGreaterThanOrEqual(2);
    expect(clearance(make('left', 'Revkoniko', 'Revkoniko'))).toBeGreaterThanOrEqual(2);
  });
});

describe('the route symbol\'s stem', () => {
  const symbol = (d: Doc) => {
    const built = build(d, true);
    const sym = built.parts.find((p) => p.key === 'map')!.box;
    const top = Math.min(...built.tiles.filter((v) => v.field === 'motorway.arm' && v.w > 0).map((v) => v.y));
    return { sym, top };
  };
  it('keeps the standard height when the legend is short', () => {
    const { sym } = symbol(make('left', 'Revkoniko', '', ''));
    expect(sym.h).toBeCloseTo(22.8, 0);
  });
  it('rises with the legend, to the top of its first line, whichever way the exit goes', () => {
    for (const arrow of ['left', 'right'] as const) {
      const { sym, top } = symbol(make(arrow, 'Revkoniko', 'Revkoniko'));
      expect(sym.h).toBeGreaterThan(30);
      expect(Math.abs(sym.y - top)).toBeLessThan(0.5);
    }
  });
});

describe('a second language in an alphabet of its own', () => {
  it('is drawn even when its letters match the English', () => {
    const d = make('left', 'Inaru', 'Inaru').uk;
    expect(showsSecond(d, 'Inaru', 'Inaru')).toBe(false);
    expect(showsSecond({ ...d, second: { ...d.second, font: 'user-velari.ttf' } }, 'Inaru', 'Inaru')).toBe(true);
    expect(showsSecond({ ...d, lang: 'cy' }, 'Bangor', 'Bangor')).toBe(false);
    expect(showsSecond({ ...d, lang: 'cy' }, 'Y Barri', 'Barry')).toBe(true);
  });
});

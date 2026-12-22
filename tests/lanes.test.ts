import { describe, expect, it } from 'vitest';
import { build } from '../src/engine/layout';
import { arm, defaultDoc, type Doc, type LaneDoc, type LaneGroup } from '../src/engine/model';
import type { Box, Node } from '../src/engine/scene';
import { chevrons, laneMarks, markingOutline } from '../src/engine/uk-lanes';
import { audit, overlaps } from '../src/lint/audit';

const BORDER = 1.5;
const make = (c: Partial<LaneDoc> = {}, lang: Doc['uk']['lang'] = 'en'): Doc => {
  const doc = defaultDoc();
  doc.uk.type = 'lanes';
  doc.uk.lang = lang;
  doc.uk.lanes = { ...doc.uk.lanes, ...c };
  return doc;
};
const group = (names: string, route: string, lanes = 1, status: LaneGroup['status'] = 'nonprimary', place: LaneGroup['place'] = 'own'): LaneGroup => ({ ...arm(names, route, status), lanes, place });

const short = group('Ely', 'A10', 1, 'motorway');
const VARIANTS: Record<string, Doc> = {
  'the lane drop': make(),
  'a drop on the right': make({ side: 'right' }),
  'the sign before it': make({ layout: 'plain', distance: '½' }),
  'two lanes leaving and four ahead': make({ exit: { ...defaultDoc().uk.lanes.exit, lanes: 2 }, ahead: { ...defaultDoc().uk.lanes.ahead, lanes: 4 } }),
  'short names': make({ exit: short, ahead: { ...short, lanes: 2 } }),
  'short names, chevrons low': make({ exit: short, ahead: short, chevrons: 'low' }),
  'a road that splits': make({ layout: 'split', road: 'nonprimary', junction: '', exit: group('Pensing|Vale', 'B6733'), ahead: group('Binford|Cross', 'B4707') }),
  'Welsh': make({ road: 'primary', exit: { ...group('Barry', 'A4050', 1, 'primary'), alt: 'Y Barri' }, ahead: { ...group('Cowbridge', 'A48', 2, 'primary'), alt: 'Y Bont-faen' } }, 'cy'),
  'a panel on a motorway sign': make({ exit: group('Luton', 'A505', 1, 'primary') }),
};

/** The corners of a polygon drawn with straight lines. */
const corners = (n: Node) => (n.k === 'path' ? n.d.slice(1, -1).split('L').map((p) => p.split(' ').map(Number)) : []);
const inside = (x: number, y: number, pts: number[][]) => pts.reduce((odd, [x1, y1], i) => {
  const [x2, y2] = pts[(i + 1) % pts.length];
  return (y1 > y) !== (y2 > y) && x < x1 + ((y - y1) / (y2 - y1)) * (x2 - x1) ? !odd : odd;
}, false);
/** Whether any part of a polygon's edge or inside falls in a box. */
const touches = (b: Box, pts: number[][]) => {
  for (let x = b.x; x <= b.x + b.w; x += 0.25) for (let y = b.y; y <= b.y + b.h; y += 0.25) if (inside(x, y, pts)) return true;
  return false;
};

describe('lane drop and lane signs (TSM Ch7 section 6)', () => {
  it('draws the sign of the M6 junction 9 example at its size', () => {
    // 60 sw inside the border: chevrons up one 12 sw module over four lines of legend, 2.5 below the top (6.1.7).
    const built = build(make(), true);
    expect(built.h).toBeCloseTo(60 + 2 * BORDER, 1);
    expect(built.missing).toEqual([]);
  });
  it('lifts the arrows over the distance, as Figure 6-2 does', () => {
    // 2.5 + 24 of legend + 5 of bar and gaps + 18 of arrow + 1.5 + 8 of distance + 1.5.
    const built = build(make({ layout: 'plain', distance: '½', junction: '', exit: group('Heptondale', 'A6401', 1, 'motorway'), ahead: group('Manchester', 'A659', 2, 'motorway') }), true);
    expect(built.h - 2 * BORDER).toBeCloseTo(2.5 + 18 + 5 + 18 + 11, 0);
  });
  it('sets lane lines from the arrow tips and leaves out short pieces (6.1.5, 6.1.6)', () => {
    expect(laneMarks(21.5, 21.5)).toEqual([[1.5, 9.5], [13.5, 21.5]]);
    expect(laneMarks(30, 30)).toEqual([[1.5, 6], [10, 18], [22, 30]]);
    expect(laneMarks(21.5, 27)).toEqual([[1.5, 9.5], [13.5, 21.5]]);
  });
  it('shapes the chevron marking as Figures 6-3 and 6-4', () => {
    const [first] = chevrons('drop');
    expect(first[1][0]).toBeCloseTo(-4.49, 1);
    expect(first[1][1]).toBeCloseTo(25.16, 1);
    expect(first[2][0]).toBeCloseTo(-0.75, 1);
    expect(markingOutline('drop')[1][0]).toBeCloseTo(-12.25, 1);
    expect(markingOutline('split')[1][1]).toBeCloseTo(31.39, 1);
    const [top] = chevrons('split');
    expect(top[0][0]).toBeCloseTo(0.5 - 4.76, 1);
    expect(top[1][1]).toBeCloseTo(25.66, 1);
    expect(chevrons('split')).toHaveLength(3);
  });
  it.each(Object.entries(VARIANTS))('%s breaks no rule and keeps everything apart', (_name, doc) => {
    const built = build(doc, true);
    expect(audit(doc, built, true).filter((i) => i.level === 'fail')).toEqual([]);
    expect(overlaps(built.tiles, 0.05)).toBe(0);
    const layout = doc.uk.lanes.layout;
    // The two nodes of the plate come first; then, where there is one, the marking's outline.
    if (layout !== 'plain') {
      const outline = corners(built.nodes[2]);
      for (const t of built.tiles) expect(touches({ x: t.x - 1.4, y: t.y, w: t.w + 2.8, h: t.h }, outline)).toBe(false);
      // And no arrow runs into it.
      for (const n of built.nodes.slice(3)) {
        const shape = corners(n);
        if (shape.length === 9) for (const [x, y] of shape) expect(inside(x, y, outline)).toBe(false);
      }
    }
    for (const n of built.nodes) {
      const shape = corners(n);
      if (shape.length !== 9) continue;
      for (const t of built.tiles) expect(touches(t, shape)).toBe(false);
    }
  });
  it('refuses a distance these signs may not give (6.1.9)', () => {
    const doc = make({ layout: 'plain', distance: '5' });
    expect(audit(doc, build(doc, true), true).some((i) => i.title.includes('distance'))).toBe(true);
  });
  it('shows a junction number only on a motorway under the strict lock', () => {
    const doc = make({ road: 'primary' });
    expect(build(doc, true).tiles.some((t) => t.tag === 'patch' && t.field === 'lanes.junction')).toBe(false);
    expect(build(make(), true).tiles.some((t) => t.field === 'lanes.junction')).toBe(true);
  });
});

describe('the width of a road lane (TSM 9.1.4)', () => {
  const split = (laneWidth?: number) => make({ layout: 'split', road: 'motorway', laneWidth, exit: group('Ely', 'A10', 2, 'primary'), ahead: group('Luton', 'M1', 2, 'motorway') });
  it('makes the sign as wide as the road, with four equal lanes, and leaves the height alone', () => {
    const plain = build(split(), true), wide = build(split(3650), true);
    // 4 lanes of 3.65 m and the lane lines and borders: a little over 14.6 m
    expect(wide.w * wide.unitMm).toBeGreaterThan(14600);
    expect(wide.w * wide.unitMm).toBeLessThan(15300);
    expect(wide.w).toBeGreaterThan(plain.w);
    expect(wide.h).toBe(plain.h);
    expect(audit(split(3650) as never, wide, true).filter((i) => i.level === 'fail')).toEqual([]);
  });
  it('does nothing when no lane width is given or it is smaller than the lettering needs', () => {
    expect(build(split(), true).w).toBe(build(split(0), true).w);
    expect(build(split(200), true).w).toBe(build(split(), true).w);
  });
});

describe('legends over a sign as wide as the road (TSM 6.1.4, 9.1.4)', () => {
  const fork = (laneWidth?: number) => make({ layout: 'split', road: 'motorway', laneWidth, exit: group('Ely', 'A10', 2, 'primary'), ahead: group('Luton', 'M1', 2, 'motorway') });
  const centre = (doc: Doc, field: string) => {
    const s = build(doc, true), tiles = s.tiles.filter((t) => t.field === field);
    return (Math.min(...tiles.map((t) => t.x)) + Math.max(...tiles.map((t) => t.x + t.w))) / 2 / s.w;
  };
  it('are centred over their own two lanes on both branches', () => {
    const doc = fork(3650);
    expect(Math.abs(centre(doc, 'lanes.exit') - 0.25)).toBeLessThan(0.03);
    expect(Math.abs(centre(doc, 'lanes.ahead') - 0.75)).toBeLessThan(0.03);
  });
  it('keep hugging the outer edges on a sign at its natural width', () => {
    const doc = fork();
    expect(centre(doc, 'lanes.exit')).toBeLessThan(0.25);
    expect(centre(doc, 'lanes.ahead')).toBeGreaterThan(0.75);
  });
});

describe('a fork as wide as the road has both legends hung from the top', () => {
  const fork = (laneWidth?: number) => make({ layout: 'split', road: 'motorway', laneWidth, exit: group('Ely', 'A10', 2, 'primary'), ahead: group('Luton', 'M1', 2, 'motorway') });
  const top = (doc: Doc, field: string) => Math.min(...build(doc, true).tiles.filter((t) => t.field === field).map((t) => t.y));
  it('puts the tops of the two legends level, so the shorter one is not left sitting on its bar', () => {
    const doc = fork(3650);
    expect(Math.abs(top(doc, 'lanes.exit') - top(doc, 'lanes.ahead'))).toBeLessThan(3.5);
  });
});

describe('a gantry face over its lanes (TSM 9.1.4, Figures 9-1 and 9-3)', () => {
  const over = (lanes: number, laneWidth?: number, g = group('Ely', 'A10', lanes, 'motorway')): Doc => make({ layout: 'over', road: 'motorway', laneWidth, ahead: { ...g, lanes } });
  const arrows = (doc: Doc) => {
    const s = build(doc, true);
    const out: { id: string; x: number }[] = [];
    const walk = (nodes: Node[]) => nodes.forEach((n) => { if (n.k === 'group') { if (n.id?.startsWith('arrow.lanes.ahead.')) out.push({ id: n.id, x: n.nodes.length }); walk(n.nodes); } });
    walk(s.nodes);
    return out;
  };
  it('has one downward arrow for each lane it serves, and a bar', () => {
    for (const n of [1, 2, 3, 4]) expect(arrows(over(n))).toHaveLength(n);
  });
  it('is as wide as its lanes less a small gap, and passes the coverage check', () => {
    const doc = over(2, 3650), s = build(doc, true);
    const mm = s.w * s.unitMm;
    expect(mm).toBeGreaterThan(0.75 * 2 * 3650);
    expect(mm).toBeLessThan(2 * 3650);
    expect(audit(doc as never, s, true).filter((i) => i.level === 'fail')).toEqual([]);
    expect(audit(doc as never, s, true).some((i) => i.title === 'Covers its lanes')).toBe(true);
  });
  it('fails a face that hangs too far over the next lane, as lanes narrower than its arrows would make it', () => {
    const doc = over(2, 1000), s = build(doc, true);
    expect(audit(doc as never, s, true).some((i) => i.level === 'fail' && i.title.includes('too far'))).toBe(true);
  });
  it('centres its legend on the face', () => {
    const doc = over(2, 3650), s = build(doc, true), tiles = s.tiles.filter((t) => t.field === 'lanes.ahead');
    const mid = (Math.min(...tiles.map((t) => t.x)) + Math.max(...tiles.map((t) => t.x + t.w))) / 2;
    expect(Math.abs(mid - s.w / 2)).toBeLessThan(0.6);
  });
});

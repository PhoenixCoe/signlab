import { beforeAll, describe, expect, it } from 'vitest';
import { build } from '../src/engine/layout';
import { defaultDoc, type Doc } from '../src/engine/model';
import { LANE_EXTENT, LANE_JOIN, laneCount, laneJoinSvg } from '../src/engine/lane-join';
import { byCode, loadArtwork, officialFor } from '../src/engine/official';
import { sceneToSvg } from '../src/engine/scene';
import { pickSign } from '../src/lib/docs';
import { signPanel } from '../src/lib/fields';

/** Diagrams 873 and 874 with more lanes on the main road: TSRGD 2016 Sch 11 Pt 2 item 14, Pt 5 para 6. */
const docFor = (code: string, lanes?: number): Doc => {
  const d = defaultDoc();
  d.uk.type = 'official';
  d.uk.official = { ...pickSign(byCode(code)!.id), ...(lanes ? { lanes } : {}) };
  return d;
};
const viewBox = (svg: string) => (/viewBox="0 0 ([\d.]+) ([\d.]+)"/.exec(svg) ?? []).slice(1).map(Number);
const paths = (svg: string) => [...svg.matchAll(/<path /g)].length;

describe('lane-join diagrams with more lanes on the main road', () => {
  beforeAll(async () => { await loadArtwork(['873+876', '874'].map((c) => byCode(c)!.id)); });

  it('keeps the drawing\'s own lanes unchanged', () => {
    for (const code of Object.keys(LANE_JOIN)) {
      const s = byCode(code)!;
      expect(officialFor({ ...pickSign(s.id), lanes: 2 })).toBe(officialFor(pickSign(s.id)));
      expect(laneCount(code, undefined)).toBe(2);
      expect(laneCount(code, 99)).toBe(LANE_JOIN[code].max);
      expect(laneCount(code, 0)).toBe(2);
    }
  });

  it('grows the view box by what the constants say and adds one arrow a lane', async () => {
    for (const code of Object.keys(LANE_JOIN)) {
      const s = byCode(code)!;
      const base = await import(`../src/data/signs/uk-${s.category}.json`).then((m) => (m.default as string[])[Number(s.id.slice(s.id.lastIndexOf('-') + 1))]);
      const [w0, h0] = viewBox(base);
      for (let n = 3; n <= LANE_JOIN[code].max; n++) {
        const out = laneJoinSvg(code, base, n)!;
        expect(out, `${code} ${n}`).not.toBeNull();
        const [w, h] = viewBox(out.svg);
        expect(w).toBeCloseTo(w0 + (n - 2) * LANE_EXTENT[code].w, 1);
        expect(h).toBeCloseTo(h0 + (n - 2) * LANE_EXTENT[code].h, 1);
        expect(paths(out.svg)).toBe(paths(base) + (n - 2));
        // Nothing is drawn outside the board.
        const nums = [...out.svg.matchAll(/d="([^"]+)"/g)].flatMap((m) => m[1].match(/-?\d*\.?\d+/g)!.map(Number));
        expect(Math.max(...nums)).toBeLessThanOrEqual(Math.max(w, h) * 10 + 1);
        expect(Math.min(...nums)).toBeGreaterThanOrEqual(-1);
      }
    }
  });

  it('is drawn in SignLab at the width the extra lanes need', () => {
    const base = build(docFor('873+876'), true);
    const three = build(docFor('873+876', 3), true);
    const e = LANE_EXTENT['873+876'].w;
    expect(three.w / base.w).toBeCloseTo((byCode('873+876')!.vw + e) / byCode('873+876')!.vw, 2);
    expect(sceneToSvg(three)).not.toBe(sceneToSvg(base));
    const slip = build(docFor('874', 3), true);
    expect(slip.h).toBeGreaterThan(build(docFor('874'), true).h);
  });

  it('offers the lane count in the editor panel, only for the two lane-join diagrams', () => {
    const lanesField = (code: string, d: Doc) => signPanel({ built: build(d, true), fonts: [] } as never, d).fields.find((f) => f.label === 'Lanes on the main road');
    const d = docFor('873+876');
    const f = lanesField('873+876', d)!;
    expect(f).toBeTruthy();
    expect(f.t === 'num' && [f.value, f.min, f.max]).toEqual([2, 2, 6]);
    const after = f.t === 'num' ? f.set(d, 4) : d;
    expect(after.uk.official.lanes).toBe(4);
    expect(lanesField('874', docFor('874'))).toBeTruthy();
    expect(lanesField('868M', docFor('868M'))).toBeUndefined();
  });
});

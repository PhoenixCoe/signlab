import { beforeAll, describe, expect, it } from 'vitest';
import { CHEVRON, chevronCount, chevronSvg, chevronViewWidth } from '../src/engine/chevrons';
import { build } from '../src/engine/layout';
import { defaultDoc, type Doc } from '../src/engine/model';
import { byCode, loadArtwork, officialFor, OFFICIAL, signSize } from '../src/engine/official';
import { audit } from '../src/lint/audit';
import { sceneToSvg } from '../src/engine/scene';
import { pickSign } from '../src/lib/docs';
import { signPanel } from '../src/lib/fields';

/** Diagram 515, sharp deviation of route: TSRGD 2016 Sch 2 Pt 6 item 3, TSM Chapter 4 section 3.4. */
const docFor = (c: Partial<Doc['uk']['official']> = {}): Doc => {
  const d = defaultDoc();
  d.uk.type = 'official';
  d.uk.official = { ...pickSign(byCode('515')!.id), ...c };
  return d;
};
const nums = (svg: string, tag: string) => [...svg.matchAll(new RegExp(`<path fill="${tag}" d="([^"]+)"`, 'g'))].map((m) => m[1]);

describe('diagram 515, the chevron board', () => {
  beforeAll(async () => { await loadArtwork([byCode('515')!.id]); });

  it('is in the official library as a diagram of the Regulations', () => {
    expect(OFFICIAL.filter((s) => s.code === '515')).toHaveLength(1);
    expect(byCode('515')!.sizes).toEqual([400, 600, 800]);
  });

  it('draws three chevrons as the working drawing P515 does, and one more for each step of 594', () => {
    expect(chevronViewWidth(3)).toBeCloseTo(178.4, 5);
    expect(chevronViewWidth(1)).toBeCloseTo(59.6, 5);
    expect(chevronCount(undefined)).toBe(3);
    expect(chevronCount(0)).toBe(CHEVRON.min);
    expect(chevronCount(99)).toBe(CHEVRON.max);
    for (let n = 1; n <= CHEVRON.max; n++) {
      const { svg, vw, vh } = chevronSvg(n, false);
      expect(vh).toBe(40);
      expect(svg).toContain(`viewBox="0 0 ${+vw.toFixed(2)} 40"`);
      expect((nums(svg, '#FFFFFF')[0].match(/M/g) ?? []).length).toBe(n);
    }
  });

  it('points right when asked: the mirror image of the left-pointing board', () => {
    const left = nums(chevronSvg(2, false).svg, '#FFFFFF')[0].match(/-?\d+\.?\d*/g)!.map(Number);
    const right = nums(chevronSvg(2, true).svg, '#FFFFFF')[0].match(/-?\d+\.?\d*/g)!.map(Number);
    const w = 2 * CHEVRON.step + CHEVRON.edge;
    for (let i = 0; i < left.length; i += 2) {
      expect(right[i]).toBeCloseTo(w - left[i], 1);
      expect(right[i + 1]).toBe(left[i + 1]);
    }
  });

  it('keeps every white shape inside the black board', () => {
    for (const right of [false, true]) {
      const { svg } = chevronSvg(4, right);
      const all = nums(svg, '#FFFFFF')[0].match(/-?\d+\.?\d*/g)!.map(Number);
      const xs = all.filter((_, i) => i % 2 === 0), ys = all.filter((_, i) => i % 2 === 1);
      expect(Math.min(...xs)).toBeGreaterThanOrEqual(0);
      expect(Math.max(...xs)).toBeLessThanOrEqual(4 * CHEVRON.step + CHEVRON.edge);
      expect([Math.min(...ys), Math.max(...ys)]).toEqual([0, CHEVRON.height]);
    }
  });

  it('is sized by its height, 800 mm unless set (over 60 mph), and is 1200 mm wide with one chevron', () => {
    const one = officialFor({ ...pickSign(byCode('515')!.id), chevrons: 1 });
    const s = signSize(one, { ...pickSign(byCode('515')!.id), chevrons: 1 });
    expect(s.size).toBe(800);
    expect(s.h).toBeCloseTo(800, 5);
    expect(s.w).toBeCloseTo(1192, 0);
    const small = signSize(one, { ...pickSign(byCode('515')!.id), chevrons: 1, size: 400 });
    expect(small.h).toBeCloseTo(400, 5);
    expect(small.w).toBeCloseTo(596, 0);
  });

  it('is drawn in SignLab, wider with more chevrons, and different when mirrored', () => {
    const a = build(docFor({ chevrons: 1 }), true), b = build(docFor({ chevrons: 3 }), true);
    expect(b.w / a.w).toBeCloseTo(chevronViewWidth(3) / chevronViewWidth(1), 2);
    expect(sceneToSvg(build(docFor({ chevrons: 2, right: true }), true))).not.toBe(sceneToSvg(build(docFor({ chevrons: 2 }), true)));
  });

  it('checks the height against the permitted ones and offers the editor fields', () => {
    const run = (d: Doc) => audit(d, build(d, true), false);
    const ok = run(docFor({ size: 800 }));
    expect(ok.some((i) => i.title === 'Permitted size' && i.level === 'pass')).toBe(true);
    const bad = run(docFor({ size: 700 }));
    expect(bad.some((i) => i.level === 'fail' && /permitted size/.test(i.title))).toBe(true);
    const d = docFor({ chevrons: 2 });
    const fields = signPanel({ built: build(d, true), fonts: [] } as never, d).fields;
    const count = fields.find((f) => f.label === 'Chevrons' && f.t === 'num')!;
    expect(count.t === 'num' && [count.value, count.min, count.max]).toEqual([2, 1, 8]);
    const dir = fields.find((f) => f.label === 'Chevrons point')!;
    expect(dir.t === 'pick' && dir.set(d, 'right').uk.official.right).toBe(true);
    expect(fields.find((f) => f.label === 'Height')).toBeTruthy();
  });
});

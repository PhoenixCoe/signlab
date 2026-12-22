import { beforeAll, describe, expect, it } from 'vitest';
import { build } from '../src/engine/layout';
import { defaultDoc, type Doc, type OfficialDoc } from '../src/engine/model';
import { byCode, findSigns, loadArtwork, OFFICIAL, officialById, plateXh, signSize, wordsOf } from '../src/engine/official';
import { VARIANTS } from '../src/engine/variants';
import { CIRCLE, circlePlate, WARNING, warningPlate } from '../src/engine/plates';
import { sceneToSvg } from '../src/engine/scene';
import { audit } from '../src/lint/audit';
import { sceneToPdf } from '../src/export/pdf';
import { pickSign } from '../src/lib/docs';

const docFor = (official: Partial<OfficialDoc> & { id: string }): Doc => {
  const doc = defaultDoc();
  doc.uk.type = 'official';
  doc.uk.official = { ...pickSign(official.id), ...official, id: byCode(official.id)!.id };
  return doc;
};
const groups = [...new Set(OFFICIAL.map((s) => s.group))];
const sign = (group: string) => OFFICIAL.find((s) => s.group === group)!;

describe('the official sign library', () => {
  beforeAll(async () => { await loadArtwork(OFFICIAL.map((s) => s.id)); });

  it('draws every sign, with path data only', () => {
    for (const s of OFFICIAL) {
      const doc = docFor({ id: s.code });
      doc.uk.official.id = s.id;
      const built = build(doc, true);
      const svg = sceneToSvg(built);
      expect(svg.length, s.code).toBeGreaterThan(300);
      expect(svg, s.code).toContain('<path');
      expect(svg, s.code).not.toContain('NaN');
      expect(built.w, s.code).toBeGreaterThan(0);
      expect(built.h, s.code).toBeGreaterThan(0);
    }
  });

  it('finds signs by everyday words', () => {
    for (const q of ['no entry', 'no waiting', 'no parking', 'give way', 'stop', 'u turn', 'school', 'bikes', 'speed limit 30']) expect(findSigns(OFFICIAL, q).length, q).toBeGreaterThan(0);
    expect(findSigns(OFFICIAL, '616')[0].code).toBe('616');
  });

  it('sizes a triangle by its height', () => {
    const s = byCode('545')!;
    expect(signSize(s, pickSign(s.id))).toMatchObject({ size: 600, h: 600 });
    expect(signSize(s, { ...pickSign(s.id), size: 900 }).h).toBeCloseTo(900);
  });

  it('can draw and export every permitted plate', () => {
    for (const group of groups) {
      const s = sign(group);
      const options = s.shape === 'circle' ? (CIRCLE[group]?.plates ?? []).map((set) => ({ circle: set.join(',') }))
        : (WARNING[group] ?? []).map((_, plate) => ({ plate }));
      for (const o of options) {
        const doc = docFor({ id: s.code, distance: '400 yds', ...o });
        doc.uk.official.id = s.id;
        const built = build(doc, true);
        expect(built.tiles.length + (sceneToSvg(built).match(/<path/g)?.length ?? 0), `${group} ${JSON.stringify(o)}`).toBeGreaterThan(0);
        expect(built.missing, group).toEqual([]);
        expect(() => sceneToPdf(built, 10), group).not.toThrow();
      }
    }
  });

  it('writes the wording the law gives', () => {
    const o = pickSign(byCode('606')!.id);
    expect(circlePlate({ ...o, circle: '8,3', classes: ['buses', 'taxis'] })!.groups).toEqual([['Mon - Sat', '8 am - 6 pm'], ['except', 'buses and taxis']]);
    // "buses" and "local buses" are never named together.
    expect(circlePlate({ ...o, circle: '3', classes: ['buses', 'local buses'] })!.groups).toEqual([['Except', 'buses']]);
    expect(circlePlate({ ...o, circle: '5' })!.groups).toEqual([['End']]);
    const bend = pickSign(byCode('512')!.id);
    const all = WARNING['512'].map((_, plate) => warningPlate('512', { ...bend, plate })!.groups.flat().join(' '));
    expect(all.every(Boolean)).toBe(true);
  });

  it('matches the plate x-height to the sign', () => {
    expect(plateXh(byCode('545')!, pickSign(byCode('545')!.id))).toBe(62.5);
    expect(plateXh(byCode('606')!, pickSign(byCode('606')!.id))).toBe(50);
  });

  it('fails a size or wording that is not permitted', () => {
    const doc = docFor({ id: '545', size: 640 });
    expect(audit(doc, build(doc, true), true).some((i) => i.level === 'fail')).toBe(true);
    const free = docFor({ id: '545', own: 'Ducks' });
    expect(audit(free, build(free, false), false).some((i) => i.level === 'fail')).toBe(true);
    const fine = docFor({ id: '545', plate: 0 });
    expect(audit(fine, build(fine, true), true).filter((i) => i.level === 'fail')).toEqual([]);
  });

  it('only ever offers a sign its own second plates', () => {
    const doc = docFor({ id: '606', extra: ['511'] });
    const built = build(doc, true);
    expect(built.h).toBe(signSize(byCode('606')!, doc.uk.official).h);
    expect(officialById(doc.uk.official.id)!.code).toBe('606');
  });
});

describe('wording typed over a sign (Schedule 7 Part 2)', () => {
  beforeAll(async () => { await loadArtwork(['646', '664', '667.1'].flatMap((c) => (byCode(c) ? [byCode(c)!.id] : []))); });
  const check = (code: string) => {
    const s = byCode(code)!;
    const i = wordsOf(s.id).findIndex(Boolean);
    expect(i, code).toBeGreaterThanOrEqual(0);
    const doc = docFor({ id: code });
    doc.uk.official.id = s.id;
    doc.uk.official.words = { [i]: 'TEST' };
    return audit(doc, build(doc, false), false);
  };
  it('refuses new wording where the table allows no variants', () => {
    expect(check('664').some((r) => r.level === 'fail' && /may not be varied/.test(r.title))).toBe(true);
  });
  it('accepts new wording where the table allows it', () => {
    const r = check('646');
    expect(r.some((x) => x.level === 'pass' && /permits/.test(x.title))).toBe(true);
    expect(r.some((x) => x.level === 'fail')).toBe(false);
  });
  it('lists every Schedule 7 sign table entry with its reference', () => {
    expect(Object.keys(VARIANTS).length).toBeGreaterThan(40);
    for (const v of Object.values(VARIANTS)) expect(v.ref).toMatch(/Sch (7|8|9|10)/);
  });
});

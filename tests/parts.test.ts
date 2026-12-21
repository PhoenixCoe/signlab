/** The parts of a sign that the editor picks up, and the changes made to them. */
import { beforeAll, describe, expect, it } from 'vitest';
import { build } from '../src/engine/layout';
import { defaultDoc, noEdits, type Doc } from '../src/engine/model';
import { makeItem } from '../src/engine/free';
import { byCode, loadArtwork } from '../src/engine/official';
import { pickSign } from '../src/lib/docs';
import { sceneToSvg } from '../src/engine/scene';
import { sceneToPdf } from '../src/export/pdf';

const uk = (type: Doc['uk']['type']): Doc => { const d = defaultDoc(); d.uk = { ...d.uk, type, lang: 'en' }; return d; };
const us = (type: Doc['us']['type']): Doc => { const d = defaultDoc(); d.country = 'us'; d.us = { ...d.us, type }; return d; };
const keys = (d: Doc) => build(d, true).parts.map((p) => p.key);

describe('parts', () => {
  beforeAll(async () => { await loadArtwork([byCode('545')!.id, byCode('670')?.id ?? byCode('545')!.id]); });

  it('names what can be picked up on each map and arrow sign', () => {
    expect(keys(uk('roundabout'))).toEqual(expect.arrayContaining(['ring', 'stem', 'arm.exits.0', 'exits.0', 'exits.1', 'exits.2']));
    expect(keys(uk('junction'))).toEqual(expect.arrayContaining(['map', 'junction.ahead', 'junction.left', 'junction.right']));
    expect(keys(uk('stack'))).toEqual(expect.arrayContaining(['arrow.rows.0', 'rows.0', 'arrow.rows.2']));
    expect(keys(uk('flag'))).toEqual(expect.arrayContaining(['arrow.flag', 'flag']));
    expect(keys(uk('motorway'))).toEqual(expect.arrayContaining(['map', 'motorway.arm', 'motorway.junction', 'motorway.distance']));
    expect(keys(uk('lanes'))).toEqual(expect.arrayContaining(['lanes.exit', 'lanes.ahead', 'arrow.lanes.exit.0', 'marking', 'lines']));
    expect(keys(us('guide'))).toEqual(expect.arrayContaining(['shields.0', 'dests.0', 'dests.1', 'arrow.bottom', 'exit']));
    expect(keys(us('street'))).toEqual(['street']);
  });

  it('keeps every part inside the sign and leaves an untouched sign untouched', () => {
    for (const d of [uk('roundabout'), uk('stack'), uk('lanes'), us('guide'), us('warning')]) {
      const s = build(d, true);
      for (const p of s.parts) {
        expect(p.box.x).toBeGreaterThanOrEqual(-0.01);
        expect(p.box.x + p.box.w).toBeLessThanOrEqual(s.w + 0.01);
        expect(p.box.y + p.box.h).toBeLessThanOrEqual(s.h + 0.01);
      }
      expect(sceneToSvg(build({ ...d, edits: noEdits() }, true))).toBe(sceneToSvg(s));
    }
  });

  it('moves and removes a part with its lettering', () => {
    const d = uk('roundabout');
    const before = build(d, true);
    const was = before.parts.find((p) => p.key === 'exits.0')!.box;
    d.edits = { ...noEdits(), moves: { 'exits.0': [3, -2] } };
    const moved = build(d, true);
    const now = moved.parts.find((p) => p.key === 'exits.0')!.box;
    expect(now.x).toBeCloseTo(was.x + 3);
    expect(now.y).toBeCloseTo(was.y - 2);
    const tile = (s: typeof moved) => s.tiles.find((t) => t.field === 'exits.0')!;
    expect(tile(moved).x).toBeCloseTo(tile(before).x + 3);
    d.edits = { ...noEdits(), hidden: ['arm.exits.0'] };
    expect(build(d, true).parts.some((p) => p.key === 'arm.exits.0')).toBe(false);
  });

  it('thickens lettering only, by the same amount at any glyph scale', () => {
    const d = uk('roundabout');
    d.edits = { ...noEdits(), stroke: { 'exits.0': { w: 0.25, colour: '' }, 'arm.exits.0': { w: 0.25, colour: '' } } };
    const svg = sceneToSvg(build(d, true));
    expect(svg).toContain('paint-order="stroke"');
    // Transport glyphs are drawn at a hundredth of a stroke width, so 0.25 each side is 50 glyph units.
    expect(svg).toContain('stroke-width="50"');
    const plain = sceneToSvg(build(uk('roundabout'), true));
    d.edits = { ...noEdits(), stroke: { 'arm.exits.0': { w: 0.25, colour: '' } } };
    expect(sceneToSvg(build(d, true))).toBe(plain);
    d.edits = { ...noEdits(), stroke: { 'exits.0': { w: 0.25, colour: '#FF0000' } } };
    expect(new TextDecoder().decode(sceneToPdf(build(d, true), 10))).toContain('1 0 0 RG');
  });

  it('draws added arrows, symbols and words over the sign', () => {
    const d = uk('roundabout');
    const s = build(d, true);
    const base = { w: s.w, h: s.h, unit: 'mm' as const, bg: '#FFFFFF' };
    const added = [
      makeItem(base, { kind: 'arrow', glyph: 'up-right', h: 16, x: 20, y: 20 }),
      makeItem(base, { kind: 'symbol', glyph: 'lorry', h: 10, x: 40, y: 20 }),
      makeItem(base, { kind: 'text', text: 'Airport', h: 5.6, x: 40, y: 10 }),
    ];
    d.edits = { ...noEdits(), added };
    const out = build(d, true);
    for (const item of added) expect(out.parts.some((p) => p.key === item.id)).toBe(true);
    expect(out.tiles.some((t) => t.field === added[2].id && t.str === 'Airport')).toBe(true);
  });

  it('splits an official sign picture into its face and its pieces', () => {
    const d = uk('official');
    d.uk.official = pickSign(byCode('545')!.id);
    const parts = build(d, true).parts;
    expect(parts.filter((p) => p.key.startsWith('art.')).length).toBeGreaterThan(0);
  });
});

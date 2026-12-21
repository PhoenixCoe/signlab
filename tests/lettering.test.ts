/// <reference types="node" />
import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';
import { build, resolve } from '../src/engine/layout';
import { defaultDoc, type Doc } from '../src/engine/model';
import { fontsWanted } from '../src/engine/own';
import { sceneToSvg } from '../src/engine/scene';
import { registerShapingFont } from '../src/engine/shaped';
import { audit } from '../src/lint/audit';

const make = (change: (d: Doc) => void) => {
  const d = defaultDoc();
  change(d);
  return d;
};
const drawing = (d: Doc, strict: boolean) => sceneToSvg(build(d, strict));
const fails = (d: Doc, strict: boolean) => {
  const real = resolve(d, strict);
  return audit(real, build(real, strict), strict).filter((i) => i.level === 'fail').map((i) => i.title);
};

/** Each case gives one part of one sign another alphabet. */
const CASES: Record<string, [(d: Doc) => void, (d: Doc) => void]> = {
  'a direction': [(d) => { d.uk.type = 'stack'; }, (d) => { d.uk.rows[0] = { ...d.uk.rows[0], font: 'fhwa-d' }; }],
  'a junction name': [(d) => { d.uk.type = 'stack'; d.uk.junctionName = 'Cross Hands'; }, (d) => { d.uk.fonts = { junctionName: 'fhwa-d' }; }],
  'a motorway junction number': [(d) => { d.uk.type = 'motorway'; d.uk.motorway = { ...d.uk.motorway, junction: '32' }; }, (d) => { d.uk.fonts = { 'motorway.junction': 'fhwa-d' }; }],
  'a plate under an official sign': [(d) => { d.uk.type = 'official'; d.uk.official = { ...d.uk.official, id: '516', plate: 0, distance: '400 yds' }; }, (d) => { d.uk.official = { ...d.uk.official, font: 'fhwa-d' }; }],
  'a shield': [(d) => { d.country = 'us'; d.us.type = 'guide'; }, (d) => { d.us.shields[0] = { ...d.us.shields[0], font: 'transport-heavy' }; }],
  'the places': [(d) => { d.country = 'us'; d.us.type = 'guide'; }, (d) => { d.us.fonts = { dests: 'transport-heavy' }; }],
  'a street name': [(d) => { d.country = 'us'; d.us.type = 'street'; }, (d) => { d.us.fonts = { street: 'transport-heavy' }; }],
  'a warning message': [(d) => { d.country = 'us'; d.us.type = 'warning'; }, (d) => { d.us.fonts = { word: 'transport-heavy' }; }],
  'a speed': [(d) => { d.country = 'us'; d.us.type = 'speed'; }, (d) => { d.us.fonts = { speed: 'transport-heavy' }; }],
};

describe('lettering chosen for one part', () => {
  for (const [name, [base, change]] of Object.entries(CASES)) {
    it(`redraws ${name} in free edit only, and says so`, () => {
      const plain = make(base);
      const own = make((d) => { base(d); change(d); });
      expect(drawing(own, false)).not.toBe(drawing(plain, false));
      expect(drawing(own, true)).toBe(drawing(plain, true));
      expect(fails(own, false).join(' ')).toMatch(/lettering/);
      expect(fails(own, true)).toEqual(fails(plain, true));
    });
  }
  it('keeps the standard alphabet for text a chosen font cannot draw', async () => {
    const file = await readFile(new URL('../node_modules/@fontsource/noto-sans-arabic/files/noto-sans-arabic-arabic-500-normal.woff2', import.meta.url));
    await registerShapingFont('noto-arabic', 'Arabic', file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer);
    const d = make((v) => { v.uk.type = 'stack'; v.uk.lang = 'en'; v.uk.rows[0] = { ...v.uk.rows[0], names: 'مطار', font: 'noto-arabic' }; });
    expect(build(d, false).missing).toEqual([]);
  });
  it('asks for every font a part uses', () => {
    const d = make((v) => { v.uk.rows[0] = { ...v.uk.rows[0], font: 'noto-arabic' }; v.us.fonts = { exit: 'noto-sc' }; });
    expect(fontsWanted(d)).toEqual(expect.arrayContaining(['noto-arabic', 'noto-sc']));
  });
});

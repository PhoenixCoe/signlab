import { describe, expect, it } from 'vitest';
import { build, SIGN_TYPES } from '../src/engine/layout';
import { defaultDoc, type Doc, type UkType, type UsType } from '../src/engine/model';
import { sceneToSvg, type Node } from '../src/engine/scene';
import arabic from '@fontsource/noto-sans-arabic/files/noto-sans-arabic-arabic-500-normal.woff2?inline';
import { registerShapingFont, shaped } from '../src/engine/shaped';
import { chevronWidth, patchWidth, roundingZ } from '../src/engine/uk';
import { segments } from '../src/engine/uk-text';
import { LETTERS } from '../src/engine/us';
import tiles from '../src/data/tiles.json';
import { atlasFor, glyphFor, run } from '../src/engine/fonts';
import { typeset } from '../src/engine/text';
import { audit, overlaps } from '../src/lint/audit';
import { cleanName, svgAtScale, UK_CMYK } from '../src/export/files';
import { parsePath, sceneToPdf } from '../src/export/pdf';
import { pixelSize, withJpegDpi, withPngDpi } from '../src/export/raster';
import { recommendedScale } from '../src/export/recommended';

const docFor = (country: 'uk' | 'us', type: string): Doc => {
  const doc = defaultDoc();
  doc.country = country;
  if (country === 'uk') doc.uk.type = type as UkType;
  else doc.us.type = type as UsType;
  return doc;
};
const kinds = (nodes: Node[]): string[] => nodes.flatMap((n) => (n.k === 'group' ? kinds(n.nodes) : [n.k]));
const gaps = (text: string) => segments(text).map((s) => [s.t, s.gap]);

describe('UK figures from the Traffic Signs Manual', () => {
  it('rounds overall sizes by x-height (Table 2-1)', () => {
    expect([75, 100, 125, 150, 200, 250, 300, 400].map(roundingZ)).toEqual([5, 5, 10, 10, 10, 15, 15, 20]);
  });
  it('widens the chevron with the height of a flag sign (Figure 7-1)', () => {
    expect([18, 19, 27, 35, 43, 51].map(chevronWidth)).toEqual([3, 4, 5, 6, 7, 8]);
  });
  it('sizes junction patches at 80 per cent (Figure 10-2)', () => {
    [6.4, 11.2, 16].forEach((w, i) => expect(patchWidth(i + 1)).toBeCloseTo(w));
  });
  it('spaces route numbers, distances and hyphens (Figures 2-2 and 2-3)', () => {
    expect(gaps('A483')).toEqual([['A', 0], ['483', 1]]);
    expect(gaps('1 m')).toEqual([['1', 0], ['m', 1]]);
    expect(gaps('Newton-le-Willows')).toEqual([['Newton', 0], ['-', 1.5], ['le', 1.5], ['-', 1.5], ['Willows', 1.5]]);
    expect(gaps('M. Keynes')).toEqual([['M.', 0], ['Keynes', 1.5]]);
  });
});

describe('every sign type', () => {
  const all = [...SIGN_TYPES.uk.map(([t]) => ['uk', t] as const), ...SIGN_TYPES.us.map(([t]) => ['us', t] as const)];
  it.each(all)('%s %s draws as outlines with a sensible size', (country, type) => {
    const built = build(docFor(country, type), true);
    if (type !== 'custom') expect(built.w).toBeGreaterThan(5);
    expect(built.w).toBeLessThan(2000);
    expect(Number.isFinite(built.h)).toBe(true);
    expect(kinds(built.nodes)).not.toContain('text');
    expect(sceneToSvg(built)).not.toMatch(/NaN|Infinity|undefined/);
  });
  it.each(all.filter(([, t]) => t !== 'custom'))('%s %s keeps its lettering tiles apart', (country, type) => {
    expect(overlaps(build(docFor(country, type), true).tiles, 0.05)).toBe(0);
  });
  it('keeps motorway signs blue whatever road colour was picked before', () => {
    for (const status of ['nonprimary', 'primary'] as const) {
      const doc = docFor('uk', 'motorway');
      doc.uk.status = status;
      const built = build(doc, true);
      expect(built.specs).toContainEqual(['Background', '#0079C1']);
      expect(sceneToSvg(built)).toContain('fill="#0079C1"');
    }
  });
  it('ignores overrides under the strict lock', () => {
    const doc = docFor('uk', 'roundabout');
    doc.uk.override = { bg: '#ff00ff' };
    expect(sceneToSvg(build(doc, true))).not.toContain('#ff00ff');
    expect(sceneToSvg(build(doc, false))).toContain('#ff00ff');
  });
  it('reports the wrong alphabet on a primary route', () => {
    const doc = docFor('uk', 'roundabout');
    doc.uk.status = 'primary';
    doc.uk.override = { font: 'transport-heavy' };
    const titles = audit(doc, build(doc, false), false).map((i) => i.title);
    expect(titles.some((t) => t.includes('must use Transport Medium, not Heavy'))).toBe(true);
  });
  it('opens on a sign that passes the rule check and can be exported', () => {
    const doc = defaultDoc();
    const fails = audit(doc, build(doc, true), true).filter((i) => i.level === 'fail');
    expect(fails).toEqual([]);
  });
  it('takes the x-height from the speed unless one is chosen', () => {
    const doc = defaultDoc();
    expect(build(doc, true).specs).toContainEqual(['x-height', '150 mm']);
    doc.uk.type = 'motorway';
    expect(build(doc, true).specs).toContainEqual(['x-height', '300 mm']);
    doc.uk.xh = 250;
    expect(build(doc, true).specs).toContainEqual(['x-height', '250 mm']);
  });
  it('has the freeway letter heights the guide sign uses', () => {
    expect(LETTERS.freeway.upper.majorA).toBe(20);
    expect(LETTERS.expressway.upper.minor).toBeCloseTo(10.667);
  });
});

describe('exports', () => {
  const green = docFor('uk', 'roundabout');
  green.uk.status = 'primary';
  const built = build(green, true);
  it('recommends full size for vectors and a sensible scale for pictures', () => {
    expect(recommendedScale(built, 'svg')).toBe(1);
    const s = recommendedScale(built, 'png');
    const px = pixelSize((built.w * built.unitMm) / s, (built.h * built.unitMm) / s, { dpi: 300 });
    expect(Math.max(px.w, px.h)).toBeLessThanOrEqual(8000);
    expect(px.tooBig).toBe(false);
  });
  it('turns DPI into pixels', () => {
    expect(pixelSize(254, 127, { dpi: 300 })).toMatchObject({ w: 3000, h: 1500, tooBig: false });
    expect(pixelSize(254, 127, { width: 1000 })).toMatchObject({ w: 1000, h: 500, dpi: 100 });
    expect(pixelSize(5000, 5000, { dpi: 600 }).tooBig).toBe(true);
  });
  it('writes the DPI into PNG and JPEG files', () => {
    const png = new Uint8Array(8 + 25 + 12);
    const out = withPngDpi(png, 300);
    expect(new DataView(out.buffer).getUint32(8 + 25 + 8)).toBe(11811);
    const jpg = withJpegDpi(new Uint8Array([0xff, 0xd8, 0xff, 0xd9]), 300);
    expect([jpg[13], (jpg[14] << 8) | jpg[15]]).toEqual([1, 300]);
  });
  it('writes SVG at the print scale', () => {
    const mm = built.w * built.unitMm;
    expect(svgAtScale(built, 10)).toContain(`width="${+(mm / 10).toFixed(3)}mm"`);
  });
  it('reads arcs and curves for PDF', () => {
    const segs = parsePath('M0 0h10v10a5 5 0 0 1-5 5q-5 0-5-5z');
    expect(segs[0]).toEqual(['M', 0, 0]);
    expect(segs.at(-1)).toEqual(['Z']);
    const curve = segs[3];
    expect(curve[0]).toBe('C');
    expect(curve.slice(-2)).toEqual([5, 15]);
  });
  it('writes a vector PDF of the right page size', () => {
    const scale = recommendedScale(built, 'pdf');
    const text = new TextDecoder().decode(sceneToPdf(built, scale, { mode: 'cmyk', cmyk: UK_CMYK }, 'test'));
    expect(text.startsWith('%PDF-1.4')).toBe(true);
    expect(text).toContain(`/MediaBox [0 0 ${Math.round((((built.w * built.unitMm) / scale) * 72000) / 25.4) / 1000}`);
    expect(text).toContain('1 0 0.91 0.42 k');
    expect(text).not.toContain('NaN');
  });
  it('cleans file names', () => {
    expect(cleanName('A470: north/south.png')).toBe('A470- north-south');
    expect(cleanName('  ..  ')).toBe('sign');
  });
});

/** The bundled font, read the way the browser receives it: as bytes. */
const arabicFont = () => {
  const data = Uint8Array.from(atob(arabic.split(',')[1]), (c) => c.charCodeAt(0));
  return data.buffer;
};

describe('fonts', () => {
  it('unpacks a WOFF2 script font and draws with it', async () => {
    await registerShapingFont('test-arabic', 'Arabic', arabicFont());
    const set = shaped('test-arabic', 'مطار', 100, '#000000');
    expect(set?.missing).toEqual([]);
    expect(set!.w).toBeGreaterThan(50);
  });
});

describe('the shipped alphabets', () => {
  it('spaces Transport letters on the Schedule 17 tile widths', () => {
    for (const id of ['medium', 'heavy'] as const) {
      const atlas = atlasFor(`transport-${id}`);
      for (const [c, w] of Object.entries(tiles[id])) if (atlas.glyphs[c]) expect([c, atlas.glyphs[c][0]]).toEqual([c, w]);
      expect(atlas.glyphs.é[0]).toBe(tiles[id].e);
    }
  });
  it('draws capitals 5.6 sw tall in Transport and 8 sw in the Motorway alphabet', () => {
    expect(atlasFor('transport-medium').glyphs.H[2]![1]).toBeCloseTo(-560, -1);
    expect(Math.abs(atlasFor('motorway').glyphs['1'][2]![1] + 800)).toBeLessThan(20); // traced: within a pixel of the drawing
    expect(atlasFor('fhwa-d').glyphs.H[2]![1]).toBeCloseTo(-1000, -1);
  });
  it('never takes the measuring letter from a traced file', () => {
    expect(atlasFor('motorway').glyphs.H).toBeUndefined();
    expect(atlasFor('transport-medium').glyphs.H[1].length).toBeGreaterThan(20);
  });
  it('keeps every character typed, borrowing from another alphabet if it must', () => {
    expect(run('motorway', 'M1 Toll', 0.01, '#fff').missing).toEqual([]);
    expect(glyphFor('motorway', 'T')!.k).toBeCloseTo(800 / 560);
  });
  it('turns typed fractions and feet and inches into the sign characters', () => {
    expect(typeset('1 1/2 miles')).toBe('1½ miles');
    expect(typeset('1/4 m, 3/4, 2/3')).toBe('¼ m, ¾, ⅔');
    expect(typeset('6\'6" and 14\'-9"')).toBe('6′6″ and 14′9″');
    expect(typeset('11/2 and 1/20 and 24/7')).toBe('11/2 and 1/20 and 24/7');
  });
});

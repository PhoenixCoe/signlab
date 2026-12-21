import { describe, expect, it } from 'vitest';
import { build } from '../src/engine/layout';
import { makeItem, shapePath } from '../src/engine/free';
import { defaultDoc, freeStart, type Doc, type FreeShape } from '../src/engine/model';
import { byCode, loadArtwork } from '../src/engine/official';
import { sceneToSvg } from '../src/engine/scene';
import { sceneToPdf } from '../src/export/pdf';
import { audit } from '../src/lint/audit';
import { newDoc } from '../src/lib/docs';

const free = (country: 'uk' | 'us' = 'uk'): Doc => newDoc({ ...defaultDoc(), country }, 'free');

describe('your own design', () => {
  it('starts in millimetres for the UK and inches for the US', () => {
    expect(build(free('uk'), true)).toMatchObject({ unit: 'mm', w: 1200, h: 750 });
    expect(build(free('us'), true)).toMatchObject({ unit: 'in', unitMm: 25.4, w: 48, h: 30 });
  });

  it('draws every shape, with and without a border, and exports it', () => {
    const shapes: FreeShape[] = ['rect', 'ellipse', 'triangle', 'diamond', 'octagon', 'arrow'];
    const doc = free();
    doc.free.items = shapes.map((shape) => makeItem(doc.free, { kind: 'shape', shape, stroke: '#E31837', strokeW: 20, radius: 10, rot: 30 }));
    const built = build(doc, true);
    expect(sceneToSvg(built)).not.toMatch(/NaN|Infinity|undefined/);
    expect(built.handles).toHaveLength(6);
    expect(() => sceneToPdf(built, 1)).not.toThrow();
    for (const s of shapes) expect(shapePath(s, 100, 80, 5, 500)).toBe('');
  });

  it('keeps everything typed, including fractions and other alphabets', () => {
    const doc = free();
    doc.free.items = [makeItem(doc.free, { kind: 'text', text: 'Farm 1 1/2\nÆsir & Co. £5', font: 'transport-heavy' }), makeItem(doc.free, { kind: 'text', text: 'I-95 North', font: 'fhwa-em' })];
    const built = build(doc, true);
    expect(built.missing).toEqual([]);
    // Two lines of text stand taller than one.
    expect(built.handles![0].h).toBeGreaterThan(built.handles![1].h);
    // Drawing never rewrites what was typed; only the drawing shows the fraction.
    expect(doc.free.items[0].text).toContain('1 1/2');
  });

  it('places official signs and says no rules are applied', async () => {
    const stop = byCode('601.1')!;
    await loadArtwork([stop.id]);
    const doc = free();
    doc.free.items = [makeItem(doc.free, { kind: 'sign', sign: stop.id, w: 600 })];
    const built = build(doc, true);
    expect(built.handles![0].w).toBe(600);
    expect(built.handles![0].h).toBeCloseTo((600 * stop.vh) / stop.vw);
    expect(sceneToSvg(built)).toContain('#E31837');
    expect(audit(doc, built, true)[0].title).toBe('Your own design');
    expect(freeStart().items).toHaveLength(2);
  });
});

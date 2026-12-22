import { describe, expect, it } from 'vitest';
import { typesetDeep } from '../src/engine/text';
import { growthOf, growToFit, fitToContents } from '../src/lib/actions';
import { blankDoc } from '../src/lib/catalog';
import { makeItem } from '../src/engine/free';

describe('pictures and the blank sign frame', () => {
  it('leaves picture data alone while still tidying typed fractions', () => {
    const src = 'data:image/png;base64,AAAA1/4BBBB1/2CCCC';
    const out = typesetDeep({ src, text: '1/2 mile' });
    expect(out.src).toBe(src);
    expect(out.text).toBe('½ mile');
  });

  it('grows a blank sign for something put past its edge, pushing the rest along', () => {
    const d = blankDoc('uk');
    const item = makeItem(d.free, { kind: 'shape', x: -50, y: 300, w: 200, h: 100 });
    const doc = { ...d, free: { ...d.free, items: [item] } };
    const g = growthOf(doc)!;
    expect(g.l).toBeGreaterThan(100);
    const grown = growToFit(doc);
    expect(grown.free.w).toBeGreaterThan(doc.free.w);
    expect(growthOf(grown)).toBeNull();
    // Everything has moved right by the growth, so it keeps its place on the sign.
    expect(grown.free.items[0].x).toBeCloseTo(item.x + g.l, 1);
  });

  it('does not grow when switched off, and can fit the sign to what is on it', () => {
    const d = blankDoc('uk');
    const item = makeItem(d.free, { kind: 'shape', x: 300, y: 300, w: 200, h: 100 });
    const off = { ...d, free: { ...d.free, grow: false, items: [{ ...item, x: 900 }] } };
    expect(growthOf(off)).toBeNull();
    const fit = fitToContents({ ...d, free: { ...d.free, items: [item] } });
    expect(fit.free.w).toBeLessThan(d.free.w);
    expect(growthOf(fit)).toBeNull();
  });
});

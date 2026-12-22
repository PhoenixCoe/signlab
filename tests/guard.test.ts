import { beforeAll, describe, expect, it } from 'vitest';
import { defaultDoc, type Doc } from '../src/engine/model';
import { byCode, loadArtwork, wordsOf } from '../src/engine/official';
import { build } from '../src/engine/layout';
import { pickSign } from '../src/lib/docs';
import { addRefusal, guarded, leaveStandard, lockStandard } from '../src/lib/guard';
import { partPanel, signPanel } from '../src/lib/fields';
import { changes } from '../src/lib/changes';

const docFor = (code: string): Doc => {
  const d = defaultDoc(); d.uk.type = 'official'; d.uk.official = { ...pickSign(code), id: byCode(code)!.id }; return d;
};
describe('the TSRGD guard', () => {
  beforeAll(async () => { await loadArtwork(['664', '646'].map((c) => byCode(c)!.id)); });
  it('refuses added things on a TSRGD sign until it is left', () => {
    const d = docFor('664');
    expect(guarded(d)).toBe(true);
    for (const k of ['text', 'symbol', 'arrow', 'shape', 'image']) expect(addRefusal(d, k), k).toMatch(/TSRGD/);
    const free = leaveStandard(d);
    expect(guarded(free)).toBe(false);
    expect(addRefusal(free, 'text')).toBeNull();
    expect(changes(free)).toEqual([]);
    expect(guarded(lockStandard(free))).toBe(true);
  });
  it('gives no box to type in where the table fixes the wording', () => {
    const d = docFor('664'); const s = byCode('664')!;
    const i = wordsOf(s.id).findIndex(Boolean);
    const panel = partPanel({ built: build(d, true), fonts: [] }, d, `words.${i}`);
    expect(panel!.fields.some((f) => f.t === 'text')).toBe(false);
    expect(panel!.fields.some((f) => f.t === 'action')).toBe(true);
  });
  it('gives a box where the table lets the wording vary', () => {
    const d = docFor('646'); const s = byCode('646')!;
    const i = wordsOf(s.id).findIndex(Boolean);
    const panel = partPanel({ built: build(d, true), fonts: [] }, d, `words.${i}`);
    expect(panel!.fields.some((f) => f.t === 'text')).toBe(true);
  });
  it('keeps the second language\'s own lettering choosable on a TSRGD sign, since TSRGD does not set it', () => {
    const d = defaultDoc(); d.uk.type = 'stack'; d.uk.lang = 'other'; d.uk.second = { ...d.uk.second, label: 'Other', font: 'user-x.ttf' };
    expect(guarded(d)).toBe(true);
    const labels = signPanel({ built: build(d, true), fonts: [['user-x.ttf', 'x.ttf']] } as never, d).fields.map((f) => f.label);
    expect(labels).toContain('Lettering of the second language');
    expect(labels).toContain('Thickness of the second language');
  });
});

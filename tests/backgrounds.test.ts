import { describe, expect, it } from 'vitest';
import { armStatuses, permit, signStatuses, RULES } from '../src/engine/backgrounds';
import { build, resolve } from '../src/engine/layout';
import { defaultDoc, arm, type Doc } from '../src/engine/model';
import { symbolSize } from '../src/engine/symbols';
import { UK } from '../src/engine/colors';
import type { Node } from '../src/engine/scene';
import { audit } from '../src/lint/audit';

const flat = (nodes: Node[]): Extract<Node, { k: 'path' }>[] =>
  nodes.flatMap((n) => (n.k === 'group' ? flat(n.nodes) : n.k === 'path' ? [n] : []));
const doc = (change: Partial<Doc['uk']>): Doc => {
  const d = defaultDoc();
  Object.assign(d.uk, { lang: 'en', ...change });
  return d;
};
const fails = (d: Doc, strict: boolean) => {
  const real = resolve(d, strict);
  return audit(real, build(real, strict), strict).filter((i) => i.level === 'fail').map((i) => i.title);
};

describe('Schedule 12 backgrounds', () => {
  it('keeps the symbols at the size of their drawings', () => {
    expect(symbolSize('lorry')).toEqual({ w: 24, h: 12.04 });
    expect(symbolSize('cycle')).toEqual({ w: 17, h: 10.04 });
    expect(symbolSize('walker')).toEqual({ w: 10, h: 14 });
    expect(symbolSize('parking').w).toBe(12);
  });
  it('offers cycle and pedestrian backgrounds only on signs without route symbols', () => {
    for (const t of ['roundabout', 'junction'] as const) expect(signStatuses(t)).not.toContain('cycle');
    for (const t of ['stack', 'flag'] as const) expect(signStatuses(t)).toEqual(expect.arrayContaining(['cycle', 'pedestrian']));
    expect(signStatuses('motorway')).toEqual(['motorway']);
  });
  it('keeps single-purpose signs to their own destinations', () => {
    for (const s of ['parking', 'tourist', 'mod', 'cycle', 'pedestrian'] as const) expect(armStatuses(s)).toEqual([s]);
  });
  it('keeps the letter height and road numbers within the law when locked', () => {
    const d = permit(doc({ type: 'flag', status: 'motorway', xh: 50 }).uk);
    expect(d.xh).toBe(RULES.motorway.xh[0]);
    const p = permit(doc({ type: 'flag', status: 'parking', flag: { ...arm('Long Street', 'A4'), dir: 'left', distance: '' } }).uk);
    expect([p.flag.status, p.flag.route]).toEqual(['parking', '']);
    expect(permit(doc({ type: 'roundabout', status: 'cycle' }).uk).status).toBe('nonprimary');
  });
  it('passes every permitted combination and says what is wrong when unlocked', () => {
    for (const type of ['stack', 'junction', 'roundabout', 'flag'] as const) {
      for (const status of signStatuses(type)) {
        expect(fails(doc({ type, status }), true), `${type} ${status}`).toEqual([]);
      }
    }
    expect(fails(doc({ type: 'roundabout', status: 'cycle' }), false)).toContain('Violation: this background cannot be used on this kind of sign');
    expect(fails(doc({ type: 'flag', status: 'tourist', flag: { ...arm('Castle', 'B1', 'tourist'), dir: 'left', distance: '' } }), false))
      .toContain('Violation: route numbers are not allowed here');
  });
  it('draws military route symbols and arrows in red', () => {
    for (const type of ['stack', 'junction', 'roundabout', 'flag'] as const) {
      const inks = flat(build(doc({ type, status: 'mod' }), true).nodes).filter((n) => n.fill === UK.red.hex);
      expect(inks.length, type).toBeGreaterThan(1);
    }
  });
});

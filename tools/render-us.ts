import { writeFileSync } from 'node:fs';
import { layoutUs } from '../src/engine/us';
import { sceneToSvg } from '../src/engine/scene';
import { DEFAULT_US, type UsDoc } from '../src/engine/model';

const base = () => structuredClone(DEFAULT_US);
const cases: [string, Partial<UsDoc>][] = [
  ['1 Interstate guide, exit plaque', {}],
  ['2 Two shields, distance', { bottom: 'distance', interchange: 'majorB', shields: [{ kind: 'interstate', number: '495', dir: 'WEST' }, { kind: 'us', number: '50', dir: 'EAST' }], dests: 'Annapolis', exit: { on: true, number: '7', side: 'right' } }],
  ['3 Exit only, left exit', { bottom: 'exitonly', shields: [{ kind: 'state', number: '267', dir: '' }], dests: 'Dulles Airport', exit: { on: true, number: '12', side: 'left' } }],
  ['4 Conventional road D1', { type: 'conventional' }],
  ['5 Street name D3-1', { type: 'street' }],
  ['6 Route assembly', { type: 'marker' }],
  ['7 Speed limit R2-1', { type: 'speed' }],
  ['8 Word regulatory', { type: 'regulatory', word: { text: 'NO\nTHRU\nTRUCKS', size: 30 } }],
  ['9 Word warning', { type: 'warning' }],
];
const out = cases.map(([name, patch]) => {
  const s = layoutUs({ ...base(), ...patch } as UsDoc);
  return { name, svg: sceneToSvg(s), w: s.w, h: s.h, u: 'in', missing: s.missing };
});
writeFileSync('tools/out/us.json', JSON.stringify(out));
console.log(out.map((o) => `${o.name}: ${Math.round(o.w)}×${Math.round(o.h)} missing=${o.missing}`).join('\n'));

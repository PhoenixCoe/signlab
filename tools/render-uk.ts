import { readFileSync, writeFileSync } from 'node:fs';
import { registerAtlas } from '../src/engine/fonts';
import { atlasFromFont } from '../src/engine/ttfAtlas';
import { layoutUk } from '../src/engine/uk';
import { sceneToSvg } from '../src/engine/scene';
import { DEFAULT_UK, type UkDoc } from '../src/engine/model';

// Optional: point SIGNLAB_TM at your own Transport Medium file for local previews (it is never committed).
const tm = process.env.SIGNLAB_TM;
if (tm) registerAtlas('transport-medium', await atlasFromFont(new Uint8Array(readFileSync(tm)).buffer as ArrayBuffer, 'transport-medium', 'Transport Medium'));

const base = () => structuredClone(DEFAULT_UK);
const cases: [string, Partial<UkDoc>][] = [
  ['1 Roundabout, Welsh, primary', { type: 'roundabout' }],
  ['2 Stack, Welsh, primary', { type: 'stack' }],
  ['3 Junction map, Welsh', { type: 'junction' }],
  ['4 Flag sign', { type: 'flag', lang: 'en' }],
  ['5 Route confirmatory, Welsh', { type: 'confirm' }],
  ['6 Motorway junction', { type: 'motorway', status: 'motorway', lang: 'en' }],
  ['7 Text plate, Welsh', { type: 'plate', status: 'nonprimary' }],
];
const out = cases.map(([name, patch]) => {
  const s = layoutUk({ ...base(), ...patch } as UkDoc);
  return { name, svg: sceneToSvg(s), w: s.w * s.unitMm, h: s.h * s.unitMm, missing: s.missing };
});
writeFileSync('tools/out/uk.json', JSON.stringify(out));
console.log(out.map((o) => `${o.name}: ${Math.round(o.w)}×${Math.round(o.h)} missing=${o.missing}`).join('\n'));

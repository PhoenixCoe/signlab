/** Splits the words read from the drawings (scripts/read-words.ts) into one small file per category, beside the artwork. */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const root = process.cwd();
const words = JSON.parse(readFileSync(`${root}/scripts/.words/words.json`, 'utf8'));
const index = JSON.parse(readFileSync(`${root}/src/data/signs/index.json`, 'utf8'));
// Only wording that, set again from its own text, matches the DfT drawing is offered for typing.
// scripts/.words/verify.json holds the pixels that differ for each block ("sign|block": n).
const verify = existsSync(`${root}/scripts/.words/verify.json`) ? Object.fromEntries(JSON.parse(readFileSync(`${root}/scripts/.words/verify.json`, 'utf8'))) : null;
const LIMIT = 100;
// Sample place names in the DfT drawings are never offered as they are: the block is set from a placeholder instead,
// as "Destination", and typing over it gives the name. `ph` is that placeholder text, line by line.
const PH = {
  'regulatory-signs-44|0': 'Weight limit\nat Destination\n(B0000)',
  'regulatory-signs-44|3': 'For Destination\nuse B0000\nand A0000',
  'speed-limit-signs-6|1': 'DESTINATION',
  'traffic-calming-9|0': 'Destination\nQuiet Lane',
  'motorway-signs-1|0': 'Destination', 'motorway-signs-7|0': 'Destination',
  'motorway-signs-8|0': 'The NORTH\nDestination\nDestination', 'motorway-signs-8|2': 'Destination', 'motorway-signs-8|4': 'Destination',
  'motorway-signs-18|0': 'Destination',
  'motorway-signs-19|0': 'Destination', 'motorway-signs-20|1': 'Destination', 'motorway-signs-21|0': 'Destination',
  'motorway-signs-22|0': 'For\nDestination\nleave at\nJunction 24',
  'motorway-signs-23|1': 'Destination\nservices',
  'motorway-signs-31|0': 'For Destination\nfollow M11',
  'motorway-signs-32|0': 'DESTINATION',
  'motorway-signs-33|2': 'Destination\nDestination',
  'motorway-signs-38|0': 'For Destination\nIndustrial Estate\nleave at\nJunction 13',
  'direction-and-tourist-signs-23|0': 'Destination\n10 miles', 'direction-and-tourist-signs-24|0': 'Destination\nCLOSED',
  'direction-and-tourist-signs-62|0': 'Destination\nIndustrial Estate',
  'direction-and-tourist-signs-78|0': 'Destination', 'direction-and-tourist-signs-79|0': 'Destination', 'direction-and-tourist-signs-79|1': 'Destination',
  'direction-and-tourist-signs-84|0': 'Destination\nStation', 'direction-and-tourist-signs-93|0': 'Destination\nEstate',
};
const dropped = [];
const cats = new Map();
for (const [id, country, cat] of index) {
  if (country !== 'uk' || !cat.startsWith('dft-')) continue;
  if (!cats.has(cat)) cats.set(cat, []);
  const kept = (words[id] ?? []).filter((_, b) => {
    if (PH[`${id.replace('uk-dft-', '')}|${b}`]) return true;
    if (!verify) return true;
    const ok = (verify[`${id.replace('uk-dft-', '')}|${b}`] ?? 0) <= LIMIT;
    if (!ok) dropped.push(`${id}|${b}`);
    return ok;
  });
  // Blocks are numbered by their place in the file, so a dropped block leaves a gap rather than renumbering.
  const all = (words[id] ?? []).map((bl, b) => {
    const ph = PH[`${id.replace('uk-dft-', '')}|${b}`];
    if (!ph) return bl;
    // The reader dropped the last N of ELKINGTON; put it back so that every letter of the sample name is replaced.
    if (id === 'uk-dft-speed-limit-signs-6' && b === 1) return { ...bl, ph, l: [['ELKINGTON', bl.l[0][1], bl.l[0][2], 116.3]], r: [...bl.r, [15, [0]]] };
    return { ...bl, ph };
  });
  cats.get(cat)[Number(id.slice(id.lastIndexOf('-') + 1))] = all.length && kept.length ? all.map((b, i) => (kept.includes(words[id][i]) ? b : null)) : 0;
}
let blocks = 0;
for (const [cat, list] of cats) {
  const art = JSON.parse(readFileSync(`${root}/src/data/signs/uk-${cat}.json`, 'utf8'));
  const out = Array.from({ length: art.length }, (_, i) => list[i] || 0);
  // Every contour named must exist, counted the way the reader counted them.
  out.forEach((bs, i) => {
    if (!bs) return;
    const paths = [...art[i].matchAll(/<path ([^>]*?)\/?>/g)].map((m) => / d="([^"]*)"/.exec(` ${m[1]}`)?.[1] ?? '');
    for (const b of bs) if (b) for (const [p, cs] of b.r) {
      const n = (paths[p].match(/M/g) ?? []).length;
      if (cs.some((c) => c >= n)) throw new Error(`${cat} ${i}: contour ${cs} of path ${p} is past ${n}`);
    }
    blocks += bs.filter(Boolean).length;
  });
  writeFileSync(`${root}/src/data/signs/words-${cat}.json`, JSON.stringify(out));
}
writeFileSync(`${root}/scripts/.words/dropped.json`, JSON.stringify(dropped, null, 1));
console.log('categories', cats.size, 'blocks kept', blocks, 'dropped', dropped.length);

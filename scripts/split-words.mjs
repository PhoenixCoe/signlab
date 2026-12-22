/** Splits the words read from the drawings (scripts/read-words.ts) into one small file per category, beside the artwork. */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const root = process.cwd();
const words = JSON.parse(readFileSync(`${root}/scripts/.words/words.json`, 'utf8'));
const index = JSON.parse(readFileSync(`${root}/src/data/signs/index.json`, 'utf8'));
// Only wording that, set again from its own text, matches the DfT drawing is offered for typing.
// scripts/.words/verify.json holds the pixels that differ for each block ("sign|block": n).
const verify = existsSync(`${root}/scripts/.words/verify.json`) ? Object.fromEntries(JSON.parse(readFileSync(`${root}/scripts/.words/verify.json`, 'utf8'))) : null;
const LIMIT = 100;
const dropped = [];
const cats = new Map();
for (const [id, country, cat] of index) {
  if (country !== 'uk' || !cat.startsWith('dft-')) continue;
  if (!cats.has(cat)) cats.set(cat, []);
  const kept = (words[id] ?? []).filter((_, b) => {
    if (!verify) return true;
    const ok = (verify[`${id.replace('uk-dft-', '')}|${b}`] ?? 0) <= LIMIT;
    if (!ok) dropped.push(`${id}|${b}`);
    return ok;
  });
  // Blocks are numbered by their place in the file, so a dropped block leaves a gap rather than renumbering.
  const all = words[id] ?? [];
  cats.get(cat)[Number(id.slice(id.lastIndexOf('-') + 1))] = all.length && kept.length ? all.map((b, i) => (kept.includes(b) ? b : null)) : 0;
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

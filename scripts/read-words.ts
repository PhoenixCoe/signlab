/**
 * Reads the lettering in the official drawings by matching each shape against the sign alphabets.
 * Run from the repository root:
 *   npx esbuild scripts/read-words.ts --bundle --platform=node --format=esm --outfile=scripts/.words/read.mjs
 *   node scripts/.words/read.mjs            (then node scripts/split-words.mjs)
 * It needs harfbuzz.wasm next to the bundle, which `npm i` already put in node_modules/harfbuzzjs.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { loadShipped } from '../src/engine/builtin';
import { atlasFor, run, type FontId } from '../src/engine/fonts';
import { parsePath } from '../src/engine/path';

const ROOT = process.cwd();
const OUT = process.env.WORDS_OUT ?? `${ROOT}/scripts/.words`;
type Pt = [number, number];
interface Ring { pts: Pt[]; index: number; x0: number; y0: number; x1: number; y1: number }
interface Shape { rings: Ring[]; x0: number; y0: number; x1: number; y1: number; path: number; fill: string; parts: [number, number][] }

function rings(d: string, k: number): Ring[] {
  const out: Pt[][] = [];
  let cur: Pt[] = [], last: Pt = [0, 0];
  for (const s of parsePath(d)) {
    if (s[0] === 'M') { cur = [[s[1], s[2]]]; out.push(cur); last = [s[1], s[2]]; }
    else if (s[0] === 'L') { cur.push([s[1], s[2]]); last = [s[1], s[2]]; }
    else if (s[0] === 'C') {
      const [, a, b, c, e, f, g] = s;
      for (let i = 1; i <= 6; i++) {
        const t = i / 6, u = 1 - t;
        cur.push([u * u * u * last[0] + 3 * u * u * t * a + 3 * u * t * t * c + t * t * t * f, u * u * u * last[1] + 3 * u * u * t * b + 3 * u * t * t * e + t * t * t * g]);
      }
      last = [f, g];
    }
  }
  return out.map((pts, index) => {
    const p = pts.map(([x, y]): Pt => [x * k, y * k]);
    const xs = p.map((v) => v[0]), ys = p.map((v) => v[1]);
    return { pts: p, index, x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
  }).filter((r) => r.pts.length > 2 && r.x1 > r.x0 && r.y1 > r.y0);
}
const insideRing = (r: Ring, x: number, y: number) => {
  let c = false;
  for (let i = 0, j = r.pts.length - 1; i < r.pts.length; j = i++) {
    const [ax, ay] = r.pts[i], [bx, by] = r.pts[j];
    if ((ay > y) !== (by > y) && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) c = !c;
  }
  return c;
};
const box = (rs: Ring[]) => ({ x0: Math.min(...rs.map((r) => r.x0)), y0: Math.min(...rs.map((r) => r.y0)), x1: Math.max(...rs.map((r) => r.x1)), y1: Math.max(...rs.map((r) => r.y1)) });

interface Node_ { ring: Ring; path: number; colour: string; area: number; kids: Node_[]; parent?: Node_ }
const within = (a: Ring, b: Ring) => b.x0 >= a.x0 - 1e-6 && b.x1 <= a.x1 + 1e-6 && b.y0 >= a.y0 - 1e-6 && b.y1 <= a.y1 + 1e-6 && insideRing(a, b.pts[0][0], b.pts[0][1]);
/**
 * Every contour, each inside the smallest earlier one that holds it. A hole may be cut in the same
 * path, or painted on top afterwards in the colour of what is behind.
 */
function tree(paths: { rs: Ring[]; fill: string; evenodd: boolean }[]): Node_[] {
  const all: Node_[] = [];
  paths.forEach((p, path) => {
    const mine: Node_[] = p.rs.map((ring) => ({ ring, path, colour: p.fill, area: (ring.x1 - ring.x0) * (ring.y1 - ring.y0), kids: [] }));
    const big = [...mine].sort((a, b) => b.area - a.area);
    for (const n of big) {
      let parent: Node_ | undefined;
      for (const o of all) if (o !== n && o.area > n.area * 1.02 && (!parent || o.area < parent.area) && within(o.ring, n.ring)) parent = o;
      n.parent = parent;
      // A hole within one path shows what is behind it.
      if (parent && parent.path === path && parent.colour === p.fill && parent.parent !== undefined) n.colour = parent.parent.colour;
      else if (parent && parent.path === path && parent.colour === p.fill) n.colour = '#none';
      parent?.kids.push(n);
      all.push(n);
    }
  });
  return all;
}
/** A contour with whatever is cut out of it, as one possible letter. */
function shapes(nodes: Node_[]): Shape[] {
  return nodes.filter((n) => n.colour !== '#none' && n.colour !== n.parent?.colour).map((n) => {
    const holes = n.kids.filter((k) => k.colour !== n.colour);
    const rings = [n.ring, ...holes.map((h) => h.ring)];
    return { rings, ...box([n.ring]), path: n.path, fill: n.colour, parts: [n, ...holes].map((h) => [h.path, h.ring.index] as [number, number]) };
  });
}

const W = 20, H = 28;
function raster(rs: Ring[], b: { x0: number; y0: number; x1: number; y1: number }): Uint8Array {
  const g = new Uint8Array(W * H);
  for (let j = 0; j < H; j++) {
    const y = b.y0 + ((j + 0.5) / H) * (b.y1 - b.y0);
    const xs: number[] = [];
    for (const r of rs) for (let i = 0, k = r.pts.length - 1; i < r.pts.length; k = i++) {
      const [ax, ay] = r.pts[i], [bx, by] = r.pts[k];
      if ((ay > y) !== (by > y)) xs.push(((bx - ax) * (y - ay)) / (by - ay) + ax);
    }
    xs.sort((a, c) => a - c);
    for (let i = 0; i < W; i++) {
      const x = b.x0 + ((i + 0.5) / W) * (b.x1 - b.x0);
      let n = 0;
      while (n < xs.length && xs[n] < x) n++;
      g[j * W + i] = n % 2;
    }
  }
  return g;
}

interface Proto { font: FontId; c: string; adv: number; b: { x0: number; y0: number; x1: number; y1: number }; g: Uint8Array; outers: number; aspect: number }
interface Cand { p: Proto; score: number; k: number; base: number; ox: number; ids: number[] }

await loadShipped(async (f) => { const b = readFileSync(`${ROOT}/public/fonts/${f}`); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer; });
const protos: Proto[] = [];
for (const font of ['transport-heavy', 'transport-medium', 'motorway'] as FontId[]) {
  for (const [c, [adv, d]] of Object.entries(atlasFor(font).glyphs)) {
    if (!d || c === 'ı' || /[\ue000\s"`’‘”“|_=~^·•;—]/.test(c)) continue;
    const rs = rings(d, 1);
    if (!rs.length) continue;
    const b = box(rs);
    protos.push({ font, c, adv, b, g: raster(rs, b), outers: shapes(tree([{ rs, fill: '#000000', evenodd: true }])).length, aspect: Math.log((b.x1 - b.x0) / (b.y1 - b.y0)) });
  }
}

const index = JSON.parse(readFileSync(`${ROOT}/src/data/signs/index.json`, 'utf8')) as [string, string, string, string, string, number, number][];
const files = new Map<string, string[]>();
const svgOf = (id: string, cat: string) => {
  if (!files.has(cat)) files.set(cat, JSON.parse(readFileSync(`${ROOT}/src/data/signs/uk-${cat}.json`, 'utf8')));
  return files.get(cat)![Number(id.slice(id.lastIndexOf('-') + 1))];
};

export interface Line { font: string; str: string; x: number; y: number; k: number; w: number; fill: string; rings: [number, number[]][]; fit: number; gaps: number }
/** Lines that make one piece of wording: the same lettering, one under another. */
export interface Block {
  f: string; k: number; c: string; a: 'c' | 'l' | 'r'; p: number;
  /** The gap between words, in glyph units, where the drawing's is not the alphabet's usual 250. */
  s?: number;
  /** Added space between letters, in glyph units, where the drawing is not set at the alphabet's own spacing. */
  t?: number;
  /** Each line: its words, its left edge and baseline, and its width. */
  l: [string, number, number, number][];
  /** Which contours of which paths are these letters. */
  r: [number, number[]][];
}

function blocks(lines: Line[]): Block[] {
  const cap = (l: Line) => l.k * atlasFor(l.font as FontId).cap;
  const edges = { c: (l: Line) => l.x + l.w / 2, l: (l: Line) => l.x, r: (l: Line) => l.x + l.w };
  type Mode = 'c' | 'l' | 'r';
  /** Which alignments every line in a group still agrees with. */
  const modes = (g: Line[]): Mode[] => (['c', 'l', 'r'] as Mode[]).filter((m) => {
    const v = g.map(edges[m]);
    return Math.max(...v) - Math.min(...v) < cap(g[0]) * 0.3;
  });
  const groups: Line[][] = [];
  for (const line of [...lines].sort((a, b) => a.y - b.y || a.x - b.x)) {
    const home = groups.find((g) => {
      const last = g[g.length - 1];
      const step = line.y - last.y;
      const overlap = Math.min(last.x + last.w, line.x + line.w) - Math.max(last.x, line.x);
      // The pitch must match the lines already in the group, or the block could not be set again.
      const pitch = g.length > 1 ? (last.y - g[0].y) / (g.length - 1) : step;
      return last.font === line.font && last.fill === line.fill && Math.abs(line.k / last.k - 1) < 0.06
        && step > cap(last) * 0.9 && step < cap(last) * 2.15 && overlap > 0
        && Math.abs(step - pitch) < cap(last) * 0.12 && modes([...g, line]).length > 0;
    });
    if (home) home.push(line); else groups.push([line]);
  }
  const r2 = (v: number) => +v.toFixed(3);
  return groups.map((g) => {
    const m = modes(g);
    const rings = new Map<number, number[]>();
    for (const line of g) for (const [p, v] of line.rings) rings.set(p, [...(rings.get(p) ?? []), ...v]);
    // Letter spacing and word gaps differ from sign to sign, so take what these lines were drawn with.
    const len = (x: Line, o: { tracking?: number; space?: number } = {}) => run(x.font as FontId, x.str, x.k, '#000', o).w / x.k;
    const steps = g.filter((x) => !x.str.includes(' ') && [...x.str].length > 1).map((x) => (x.w / x.k - len(x)) / ([...x.str].length - 1)).sort((a, b) => a - b);
    const t = steps.length ? Math.round(steps[steps.length >> 1]) : 0;
    let off = 0, gaps = 0;
    for (const x of g) { const n = (x.str.match(/ /g) ?? []).length; if (n) { off += (x.w / x.k - len(x, { tracking: t })) ; gaps += n; } }
    const s = gaps ? Math.round(250 + off / gaps) : 250;
    return {
      ...(Math.abs(s - 250) > 6 ? { s } : {}),
      ...(Math.abs(t) > 4 ? { t } : {}),
      f: g[0].font, k: +(g.reduce((n, x) => n + x.k, 0) / g.length).toFixed(7), c: g[0].fill,
      a: g.length < 2 ? 'c' : m[0],
      p: r2(g.length > 1 ? (g[g.length - 1].y - g[0].y) / (g.length - 1) : cap(g[0]) * 1.45),
      l: g.map((x) => [x.str, r2(x.x), r2(x.y), r2(x.w)]),
      r: [...rings.entries()].map(([p, v]) => [p, v.sort((a, b) => a - b)]),
    };
  });
}

function read(svg: string): Line[] {
  const t = /<g transform="scale\(([\d.]+)\)">/.exec(svg);
  const scale = t ? Number(t[1]) : 1;
  if (svg.includes('<g transform=') && !t) return [];
  const paths = [...svg.matchAll(/<path ([^>]*?)\/?>/g)].map(([, a]) => ({ d: /(?:^|\s)d="([^"]*)"/.exec(a)?.[1] ?? '', fill: (/(?:^|\s)fill="([^"]*)"/.exec(a)?.[1] ?? '#000000').toUpperCase(), evenodd: /evenodd/.test(a) }));
  const count = paths.reduce((n, p) => n + (p.d.match(/[Mm]/g)?.length ?? 0), 0);
  if (count > 900 || paths.some((p) => /m/.test(p.d))) return [];
  let all: Shape[] = [];
  try { all = shapes(tree(paths.map((p) => ({ rs: rings(p.d, scale), fill: p.fill, evenodd: p.evenodd })))); } catch { return []; }
    // Letters that are in two pieces (i, j, %, accents): shapes stacked one over another, of one colour.
  const groups: number[][] = all.map((_, i) => [i]);
  for (let i = 0; i < all.length; i++) {
    for (let j = 0; j < all.length; j++) {
      const a = all[i], b = all[j];
      if (i === j || a.fill !== b.fill || b.y1 > a.y0 + (a.y1 - a.y0) * 0.1) continue;
      const overlap = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0);
      if (overlap > 0.6 * Math.min(a.x1 - a.x0, b.x1 - b.x0) && a.y0 - b.y1 < 0.35 * (a.y1 - a.y0) && b.y1 - b.y0 < 0.45 * (a.y1 - a.y0)) groups.push([i, j]);
    }
  }
  const cands: Cand[] = [];
  for (const ids of groups) {
    const rs = ids.flatMap((i) => all[i].rings);
    const b = box(rs);
    const h = b.y1 - b.y0, w = b.x1 - b.x0;
    const g = raster(rs, b), aspect = Math.log(w / h);
    for (const p of protos) {
      if (p.outers !== ids.length || Math.abs(p.aspect - aspect) > 0.1) continue;
      let miss = 0;
      // Thin letters (i, l, j, !) move a whole column when the drawing is a pixel off, so they are
      // compared with a pixel of give each way.
      if (p.aspect < -1.3) {
        for (let n = 0; n < g.length; n++) {
          if (g[n] === p.g[n]) continue;
          const x = n % W, y = (n / W) | 0, other = g[n] ? p.g : g;
          let near = false;
          for (let dy = -1; dy <= 1 && !near; dy++) for (let dx = -1; dx <= 1; dx++) { const xx = x + dx, yy = y + dy; if (xx >= 0 && xx < W && yy >= 0 && yy < H && other[yy * W + xx] === g[n]) { near = true; break; } }
          if (!near) miss++;
        }
      } else for (let n = 0; n < g.length; n++) miss += g[n] ^ p.g[n];
      const score = miss / g.length + Math.abs(p.aspect - aspect) * 0.3;
      if (score > 0.085) continue;
      const k = h / (p.b.y1 - p.b.y0);
      cands.push({ p, score, k, base: b.y1 - p.b.y1 * k, ox: b.x0 - p.b.x0 * k, ids });
    }
  }
  // Lines: the size and baseline that most shapes agree on, taken one at a time.
  const used = new Set<string>();
  const lines: Line[] = [];
  const keys = (c: Cand) => c.ids.flatMap((i) => all[i].parts.map(([p, r]) => `${p}:${r}`));
  const free = (c: Cand) => !keys(c).some((k) => used.has(k));
  const PUNCT = /[.,:'\-–°]/;
  for (;;) {
    let best: Cand[] = [], bestSum = Infinity;
    for (const seed of cands) {
      if (!free(seed) || seed.score > 0.06 || PUNCT.test(seed.p.c)) continue;
      const cap = seed.k * atlasFor(seed.p.font).cap;
      const near = cands.filter((c) => c.p.font === seed.p.font && free(c) && Math.abs(c.k / seed.k - 1) < (PUNCT.test(c.p.c) ? 0.2 : 0.045) && Math.abs(c.base - seed.base) < cap * (PUNCT.test(c.p.c) ? 0.14 : 0.07) && all[c.ids[0]].fill === all[seed.ids[0]].fill)
        // A letter in two pieces beats either piece read alone, and a letter beats a mark.
        .sort((a, b) => Number(PUNCT.test(a.p.c)) - Number(PUNCT.test(b.p.c)) || b.ids.length - a.ids.length || a.score - b.score);
      // Walk outwards from the seed, so that a line only takes what sits next to it.
      const taken = new Set(keys(seed));
      const line = [seed];
      const fits = (c: Cand) => !keys(c).some((k) => taken.has(k));
      for (let grew = true; grew;) {
        grew = false;
        for (const c of near) {
          if (!fits(c)) continue;
          const touches = line.some((m) => {
            const [l, r] = m.ox <= c.ox ? [m, c] : [c, m];
            const gap = r.ox - (l.ox + l.p.adv * l.k);
            return gap < 520 * seed.k && gap > -160 * seed.k;
          });
          if (touches) { line.push(c); keys(c).forEach((k) => taken.add(k)); grew = true; }
        }
      }
      const sum = line.reduce((n, c) => n + c.score, 0) / line.length;
      if (line.length > best.length || (line.length === best.length && sum < bestSum)) { best = line; bestSum = sum; }
    }
    if (!best.length) break;
    best.sort((a, b) => a.ox - b.ox);
    best.forEach((c) => keys(c).forEach((k) => used.add(k)));
    const k = best.map((c) => c.k).sort((a, b) => a - b)[best.length >> 1];
    const base = best.map((c) => c.base).sort((a, b) => a - b)[best.length >> 1];
    let str = '';
    best.forEach((c, n) => {
      if (n) {
        const prev = best[n - 1];
        const gap = c.ox - (prev.ox + prev.p.adv * prev.k);
        if (gap > 130 * k) str += ' '.repeat(Math.max(1, Math.round(gap / (250 * k))));
      }
      str += c.p.c;
    });
    // A single shape is only believed when it can hardly be anything else.
    if (best.length === 1 && !(best[0].score < 0.035 && /[2-9]/.test(str))) continue;
    if (!/[A-Za-z0-9]{2}|[0-9]/.test(str) || str.replace(/[^\-–.,:'°lI1 ]/g, '').length > str.length * 0.6) { if (!/^[0-9 .]+$/.test(str)) continue; }
    str = str.replace(/ +[-–] *| *[-–] +/g, ' - ').trim();
    // Set the words again and see that every letter lands where the drawing has it.
    const atlas = atlasFor(best[0].p.font);
    let x = best[0].ox, n = 0, off = 0;
    for (const c of str) {
      if (c === ' ') { if (best[n]) x = best[n].ox; continue; }
      off = Math.max(off, Math.abs(x - best[n].ox) / k);
      x += (atlas.glyphs[c]?.[0] ?? 0) * k;
      n++;
    }
    const rs = new Map<number, number[]>();
    for (const c of best) for (const i of c.ids) for (const [p, r] of all[i].parts) rs.set(p, [...(rs.get(p) ?? []), r]);
    const r2 = (v: number) => +v.toFixed(5);
    lines.push({ font: best[0].p.font, str, x: r2(best[0].ox), y: r2(base), k: +k.toFixed(7), w: r2(x - best[0].ox), fill: all[best[0].ids[0]].fill, rings: [...rs.entries()].map(([p, v]) => [p, v.sort((a, b) => a - b)]), fit: Math.round(off), gaps: 0 });
  }
  // A shape of the same colour sitting in a line that was not read means the line is wrong somewhere.
  for (const l of lines) {
    const cap = l.k * atlasFor(l.font as FontId).cap;
    l.gaps = all.filter((sh) => sh.fill === l.fill && !sh.parts.some(([p, r]) => used.has(`${p}:${r}`))
      && sh.y1 - sh.y0 > cap * 0.12 && sh.y1 - sh.y0 < cap * 1.4 && sh.x1 - sh.x0 < cap * 1.3
      && (sh.y0 + sh.y1) / 2 > l.y - cap && (sh.y0 + sh.y1) / 2 < l.y + cap * 0.1
      && sh.x1 > l.x - cap * 0.6 && sh.x0 < l.x + l.w + cap * 0.6).length;
  }
  return lines.sort((a, b) => a.y - b.y || a.x - b.x);
}

const only = process.argv.slice(2);
const out: Record<string, Block[]> = {};
const doubtful: Record<string, string> = {};
let tried = 0;
for (const [id, country, cat] of index) {
  if (country !== 'uk' || !cat.startsWith('dft-') || (only.length && !only.includes(id))) continue;
  tried++;
  const lines = read(svgOf(id, cat));
  if (lines.some((l) => l.gaps)) doubtful[id] = lines.map((l) => l.str + (l.gaps ? `[${l.gaps}]` : '')).join(' / ');
  if (lines.length) out[id] = blocks(lines);
}
if (only.length) console.log(JSON.stringify(Object.fromEntries(Object.entries(out).map(([k, v]) => [k, v.map((b) => b.l.map((l) => l[0]).join('\n'))]))), doubtful);
else {
  writeFileSync(`${OUT}/words.json`, JSON.stringify(out));
  writeFileSync(`${OUT}/doubtful.json`, JSON.stringify(doubtful, null, 1));
  console.log('signs', tried, 'with words', Object.keys(out).length, 'blocks', Object.values(out).flat().length, 'doubtful', Object.keys(doubtful).length);
}

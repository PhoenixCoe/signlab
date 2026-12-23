/**
 * A sign from the DfT's own artwork, with the plates the law lets it carry. Design units are millimetres.
 * The artwork is never redrawn; plates are set in Transport Heavy to the margins of the plate drawings.
 */
import index from '../data/signs/index.json';
import { UK } from './colors';
import { atlasFor, run, type FontId } from './fonts';
import { ownRun } from './own';
import { rrect, num } from './geom';
import type { OfficialDoc, UkDoc } from './model';
import { CIRCLE, circlePlate, DISTANCE, EXTRA, WARNING, warningPlate, type PlateText } from './plates';
import { group, part, path, type Box, type Issue, type Node, type Scene } from './scene';
import { clusters } from './parts';
import { mul, parseTransform } from './path';
import { LANE_EXTENT, LANE_JOIN, laneCount, laneJoinSvg } from './lane-join';
import { chevronCount, chevronSvg, chevronViewWidth } from './chevrons';

export type Shape = 'triangle' | 'circle' | 'octagon' | null;
export interface Official { id: string; category: string; code: string; name: string; vw: number; vh: number; group: string; sizes: number[] | null; shape: Shape; /** Lanes drawn on the main road, for the lane-join diagrams drawn with other than their own. */ lanes?: number; /** Chevrons on a diagram 515 board, and whether they point right. */ chevrons?: number; right?: boolean }
type Row = [string, string, string, string, string, number, number, string, number[] | null, Shape];

/** The one drawing outside the DfT's own sets that is still a diagram of the Regulations: 515, in the warning set. */
const EXTRA_ROWS = new Set(['uk-warning-1']);
/** Whether a catalogue row is a diagram of the Regulations, drawn by the DfT or (515) read off the working drawing. */
export const isOfficialRow = (id: string, category: string) => category.startsWith('dft-') || EXTRA_ROWS.has(id);

export const OFFICIAL: Official[] = (index as unknown as Row[])
  // The DfT's own drawings, and the one working drawing of diagram 515 (the chevron board) kept apart from them.
  .filter((e) => e[1] === 'uk' && isOfficialRow(e[0], e[2]))
  .map(([id, , category, code, name, vw, vh, grp, sizes, shape]) => ({ id, category, code, name, vw, vh, group: grp, sizes: code === '515' ? [400, 600, 800] : sizes, shape }));
/** Diagram 515 is sized by its height, 400, 600 or 800 mm (TSM Chapter 4, 3.4.4), as the triangles and circles are. */
export const bySize = (sign: Official) => !!sign.shape || sign.code === '515';
const BY_ID = new Map(OFFICIAL.map((s) => [s.id, s]));
export const officialById = (id: string) => BY_ID.get(id);
export const byCode = (code: string) => OFFICIAL.find((s) => s.code === code);
const LANED = new Map<string, Official>();
/** A lane-join diagram with the lanes asked for: the same sign, its view box grown by what the extra lanes add. */
function withLanes(sign: Official, lanes: number | undefined): Official {
  const rule = LANE_JOIN[sign.code];
  const n = rule ? laneCount(sign.code, lanes) : 0;
  if (!rule || n <= rule.base) return sign;
  const key = `${sign.id}~${n}`;
  let made = LANED.get(key);
  if (!made) {
    const e = n - rule.base, add = LANE_EXTENT[sign.code];
    made = { ...sign, lanes: n, vw: sign.vw + e * add.w, vh: sign.vh + e * add.h };
    LANED.set(key, made);
  }
  return made;
}
const CHEVRONED = new Map<string, Official>();
/** A diagram 515 board with the chevrons asked for: the same sign, its view box as wide as the chevrons need. */
function withChevrons(sign: Official, count: number | undefined, right: boolean | undefined): Official {
  if (sign.code !== '515') return sign;
  const n = chevronCount(count), key = `${sign.id}~${n}~${right ? 'r' : 'l'}`;
  let made = CHEVRONED.get(key);
  if (!made) { made = { ...sign, chevrons: n, right: !!right, vw: chevronViewWidth(n) }; CHEVRONED.set(key, made); }
  return made;
}
export const officialFor = (o: OfficialDoc) => withChevrons(withLanes(BY_ID.get(o.id) ?? byCode(o.id) ?? byCode('545')!, o.lanes), o.chevrons, o.right);

/** Everyday words for what the official names say. */
const ALSO: Record<string, string[]> = {
  no: ['no ', 'prohibit'], parking: ['parking', 'waiting'], bike: ['cycle'], bicycle: ['cycle'], car: ['motor', 'car'], kid: ['children'],
  school: ['school', 'children'], light: ['signal', 'light'], lorry: ['lorr', 'goods vehicle'], camera: ['camera'],
};
/** Signs whose diagram number or name holds every word typed. */
export function findSigns<T extends { code: string; name: string }>(list: T[], query: string): T[] {
  const words = query.toLowerCase().replace(/-/g, ' ').split(/\s+/).filter((w) => w && w !== 'sign');
  if (!words.length) return [];
  const test = words.map((w) => { const one = w.length > 3 ? w.replace(/s$/, '') : w; return ALSO[one] ?? [one]; });
  const hits = list.filter((s) => { const hay = `${s.code} ${s.name} `.toLowerCase().replace(/-/g, ' '); return test.every((alt) => alt.some((a) => hay.includes(a))); });
  const q = query.trim().toLowerCase();
  // An exact diagram number comes first, then names that hold the phrase as typed.
  const score = (s: T) => (s.code.toLowerCase() === q ? 0 : s.code.toLowerCase().startsWith(q) ? 1 : s.name.toLowerCase().includes(q) ? 2 : 3);
  return hits.sort((a, b) => score(a) - score(b));
}

/** Artwork is fetched a category at a time and kept here for the layout, which cannot wait. */
const ART = new Map<string, string>();
export const registerArtwork = (id: string, svg: string) => ART.set(id, svg);
export const hasArtwork = (id: string) => ART.has(id);
/** One file per category, fetched the first time a sign from it is wanted. */
const file = async (category: string) => (await import(`../data/signs/uk-${category}.json`)).default as string[];
export async function loadArtwork(ids: string[]): Promise<void> {
  await Promise.all(ids.filter((id) => !ART.has(id)).map(async (id) => {
    const sign = BY_ID.get(id);
    if (!sign) return;
    const at = Number(id.slice(id.lastIndexOf('-') + 1));
    const [list, words] = await Promise.all([file(sign.category), wordsFile(sign.category).catch(() => [] as ((Block | null)[] | 0)[])]);
    WORDS.set(id, words[at] || []);
    registerArtwork(id, list[at]);
  }));
}
/**
 * The wording read off a drawing (scripts/read-words.ts): each block is lines of one lettering, stacked,
 * with the contours that draw it, so that it can be picked up and typed over as one piece.
 */
export interface Block {
  /** Alphabet, scale of its glyph units, colour, alignment and the gap from one baseline to the next. */
  f: string; k: number; c: string; a: 'c' | 'l' | 'r'; p: number;
  /** The gap between words, where the drawing's is not the alphabet's usual. */
  s?: number;
  /** Added space between letters, in glyph units. */
  t?: number;
  /** Each line: the words, its left edge, its baseline and its width, in the drawing's own units. */
  l: [string, number, number, number][];
  /** The contours that are these letters, as [path, contours]. */
  r: [number, number[]][];
  /** Set where the drawing's letters are a sample place name: the sign is shown with this placeholder in its place. */
  ph?: string;
}
const WORDS = new Map<string, (Block | null)[]>();
/** For the check that sets every block again from its own text, which must look exactly like the drawing. */
export const FORCE = { on: false };
/** The blocks of a sign by number; a block that could not be checked against the drawing is null and stays drawing. */
export const wordsOf = (id: string) => WORDS.get(id) ?? [];
/** The blocks of a sign as it is drawn: a lane-join diagram with more lanes has its wording moved to match. */
function blocksFor(sign: Official): (Block | null)[] {
  const blocks = wordsOf(sign.id);
  if (!sign.lanes) return blocks;
  const e = sign.lanes - LANE_JOIN[sign.code].base, add = LANE_EXTENT[sign.code];
  return blocks.map((b) => b && { ...b, l: b.l.map(([t, x, base, w]) => [t, x + (e * add.w) / 2, base + e * add.h, w] as [string, number, number, number]) });
}
const DRAWN = new Map<string, string>();
/** The artwork of a sign as it is drawn: the drawing itself, or for a lane-join diagram the one with its lanes. */
function drawing(sign: Official): string | undefined {
  const base = ART.get(sign.id);
  if (base && sign.chevrons) {
    const key = `${sign.id}~${sign.chevrons}~${sign.right ? 'r' : 'l'}`;
    let svg = DRAWN.get(key);
    if (!svg) { svg = chevronSvg(sign.chevrons, !!sign.right).svg; DRAWN.set(key, svg); }
    return svg;
  }
  if (!base || !sign.lanes) return base;
  const key = `${sign.id}~${sign.lanes}`;
  let svg = DRAWN.get(key);
  if (!svg) { svg = laneJoinSvg(sign.code, base, sign.lanes)?.svg; if (svg) DRAWN.set(key, svg); }
  return svg ?? base;
}
const wordsFile = async (category: string) => (await import(`../data/signs/words-${category}.json`)).default as ((Block | null)[] | 0)[];
export const blockText = (b: Block) => b.l.map((l) => l[0]).join('\n');
/** What a block says when nothing has been typed over it: its placeholder, or what is drawn. */
export const defaultText = (b: Block) => b.ph ?? blockText(b);

/** The artwork a description needs: its sign and any second plates. */
export const artworkFor = (o: OfficialDoc) => [officialFor(o), ...o.extra.map(byCode)].flatMap((s) => (s ? [s.id] : []));

/** One block of wording as drawn: each line with where it starts, and (if retyped) how it is drawn. */
export interface SetLine { t: string; x: number; base: number; w: number; draw?: Node }
export function setBlock(b: Block, text: string | undefined, missing?: Set<string>, force = false, line: 'l' | 'c' | 'r' = b.a): SetLine[] {
  if (text === undefined && line !== b.a) text = blockText(b);
  if (text === undefined || (text === blockText(b) && !force && line === b.a)) return b.l.map(([t, x, base, w]) => ({ t, x, base, w }));
  const lay = (k: number) => text.split('\n').map((t) => ({ t, r: run(b.f as FontId, t, k, b.c, { ...(b.s ? { space: b.s } : {}), ...(b.t ? { tracking: b.t } : {}) }) }));
  let runs = lay(b.k);
  // A place name is set no wider than the sample it replaces, so that it stays inside its panel.
  if (b.ph !== undefined) {
    const room = Math.max(...b.l.map((l) => l[3])), wide = Math.max(...runs.map(({ r }) => r.w));
    if (wide > room && room > 0) runs = lay(b.k * (room / wide));
  }
  runs.forEach(({ r }) => r.missing.forEach((m) => missing?.add(m)));
  // The block's room is the span of its drawn lines; the lines are set to its left edge, its right edge or its middle.
  const left = Math.min(...b.l.map((l) => l[1])), right = Math.max(...b.l.map((l) => l[1] + l[3]));
  const edge = line === 'l' ? left : line === 'r' ? right : line === b.a ? b.l.reduce((n, l) => n + l[1] + l[3] / 2, 0) / b.l.length : (left + right) / 2;
  return runs.map(({ t, r }, j) => {
    const x = line === 'l' ? edge : line === 'r' ? edge - r.w : edge - r.w / 2;
    const base = b.l[0][2] + j * b.p;
    return { t, x, base, w: r.w, draw: r.draw(x, base) };
  });
}

/**
 * The wording and line-up of the user's own that still show. Under the lock only place names do: they are
 * the sign owner's to fill in, where everything else is fixed by the table.
 */
export function ownWords(sign: Official, o: OfficialDoc, strict: boolean): { words?: Record<string, string>; align?: Record<string, 'l' | 'c' | 'r'> } {
  const blocks = wordsOf(sign.id);
  const keep = <T,>(m?: Record<string, T>) => (m && strict ? Object.fromEntries(Object.entries(m).filter(([i]) => blocks[+i]?.ph !== undefined)) : m);
  return { words: keep(o.words), align: keep(o.align) };
}

/** The lines of lettering on a sign, as boxes in the drawing's own units, so that they can be clicked and typed over. */
export function wordTiles(sign: Official, words?: Record<string, string>, align?: Record<string, 'l' | 'c' | 'r'>): Box[] {
  return blocksFor(sign).flatMap((b, i) => {
    if (!b) return [];
    const cap = atlasFor(b.f as FontId).cap * b.k;
    return setBlock(b, words?.[i] ?? b.ph, undefined, false, align?.[i]).map((l) => ({ x: l.x, y: l.base - cap, w: l.w, h: cap, field: `words.${i}`, prop: 'text', str: l.t }));
  });
}

/**
 * The paths of one piece of artwork, scaled so that its view box becomes `width` units wide.
 * Lettering that has been read is cut out of the paths and kept in a part of its own (`words.N`); where
 * the wording has been retyped, the original letters are left out and the new ones set in their place.
 */
export function art(sign: Official, width: number, edit: { words?: Record<string, string>; align?: Record<string, 'l' | 'c' | 'r'>; missing?: Set<string>; force?: boolean } = {}): Node[] | null {
  const svg = drawing(sign);
  if (!svg) return null;
  const inner = /<g transform="([^"]+)">/.exec(svg)?.[1] ?? '';
  const raw = [...svg.matchAll(/<path ([^>]*?)\/?>/g)].map(([, attrs]) => {
    const get = (n: string) => new RegExp(`(?:^|\\s)${n}="([^"]*)"`).exec(attrs)?.[1];
    return { d: get('d') ?? '', fill: get('fill') ?? '#000000', rule: get('fill-rule') === 'evenodd' ? 'evenodd' as const : undefined };
  });
  const blocks = blocksFor(sign);
  const owner = new Map<string, number>();
  blocks.forEach((b, i) => b?.r.forEach(([p, cs]) => cs.forEach((c) => owner.set(`${p}:${c}`, i))));
  const nodes: Node[] = [];
  const groups = new Map<number, Extract<Node, { k: 'group' }>>();
  raw.forEach((p, pi) => {
    const mk = (d: string): Node => ({ k: 'path', d, fill: p.fill, rule: p.rule });
    if (![...owner.keys()].some((k) => k.startsWith(`${pi}:`))) { nodes.push(mk(p.d)); return; }
    const subs = p.d.split(/(?=M)/).filter(Boolean);
    const rest = subs.filter((_, c) => !owner.has(`${pi}:${c}`));
    if (rest.length) nodes.push(mk(rest.join('')));
    const mine = new Map<number, string[]>();
    subs.forEach((d, c) => { const o = owner.get(`${pi}:${c}`); if (o !== undefined) mine.set(o, [...(mine.get(o) ?? []), d]); });
    for (const [i, ds] of mine) {
      let g = groups.get(i);
      if (!g) { g = { k: 'group', id: `words.${i}`, ink: true, nodes: [] }; groups.set(i, g); nodes.push(g); }
      g.nodes.push(mk(ds.join('')));
    }
  });
  // Retyped wording replaces the original letters; the drawing's own units are tenths of the artwork's.
  for (const [i, g] of groups) {
    const b = blocks[i];
    const text = edit.words?.[i] ?? b?.ph;
    const line = edit.align?.[i] ?? b?.a;
    if (!b || (text === undefined && line === b.a) || (text === blockText(b) && !edit.force && line === b.a)) continue;
    g.nodes = [group('scale(10)', setBlock(b, text, edit.missing, edit.force, line).flatMap((l) => (l.draw ? [l.draw] : [])))];
  }
  const k = width / sign.vw;
  return [group(`scale(${+k.toFixed(6)})`, [group(inner, nodes)])];
}

/** The sign picture with its symbols and words named, so that each can be picked up. */
function pieces(nodes: Node[]): Node[] {
  const outer = nodes[0];
  const inner = outer?.k === 'group' ? outer.nodes[0] : undefined;
  if (outer?.k !== 'group' || inner?.k !== 'group') return nodes;
  return [{ ...outer, nodes: [{ ...inner, nodes: clusters(inner.nodes, mul(parseTransform(outer.tf), parseTransform(inner.tf)), 'art') }] }];
}

/** Sign size in mm: heights for triangles, circles and octagons, widths otherwise. */
export function signSize(sign: Official, o: OfficialDoc): { size: number; w: number; h: number } {
  // A lane-join diagram with more lanes is drawn at the drawing's own scale, so its usual width grows with the lanes.
  const grown = sign.lanes ? sign.vw / (BY_ID.get(sign.id)?.vw ?? sign.vw) : 1;
  // A chevron board is asked for by its height; over 60 mph TSM Chapter 4 para 3.4.4 makes it 800 mm.
  const fallback = bySize(sign) ? (sign.code === '515' ? 800 : sign.sizes!.includes(600) ? 600 : sign.sizes!.includes(750) ? 750 : sign.sizes![0]) : 600 * grown;
  const size = o.size > 0 ? o.size : fallback;
  const k = bySize(sign) ? size / sign.vh : size / sign.vw;
  return { size, w: sign.vw * k, h: sign.vh * k };
}

const PLATE_XH: Record<string, Record<number, number>> = {
  triangle: { 600: 62.5, 750: 75, 900: 100, 1200: 125, 1500: 150 },
  circle: { 450: 37.5, 600: 50, 750: 62.5, 900: 75, 1200: 100, 1500: 125 },
};
export const PLATE_HEIGHTS = [37.5, 50, 62.5, 75, 100, 125, 150];
export function plateXh(sign: Official, o: OfficialDoc): number {
  if (o.xh > 0) return o.xh;
  const table = PLATE_XH[sign.shape === 'triangle' ? 'triangle' : 'circle'];
  const size = signSize(sign, o).size;
  const at = Object.keys(table).map(Number).filter((s) => s <= size);
  return at.length ? table[Math.max(...at)] : Math.min(...Object.values(table));
}

const TILE = 8, BASE = 6, BORDER = 1.5, SIDE = 2.5, GAP = 1;
/** Heights in stroke widths of the second plates, from their drawings (P511, P513.2, P513.1A, P817.2). */
const EXTRA_SW: Record<string, number> = { '511': 31, '513': 24, '513.1A': 59.5, '817': 75.5 };

/** A block arrow 16 sw long and 8 sw high (drawing P817.2), pointing left from x. */
const arrowPath = (x: number, y: number) => `M${num(x)} ${num(y + 4)}l6 -4v2.5h10v3h-10v2.5Z`;

/** One plate, in stroke widths with its top left corner at the origin. */
function plate(text: PlateText, ctx: { missing: Set<string>; tiles: Box[] }, own?: string) {
  const lines = text.groups.flatMap((g, i) => g.map((t, j) => ({ t, gap: i && !j ? GAP : 0 })));
  const runs = lines.map((l) => ({ ...l, r: ownRun(own, l.t, 5.6, UK.black.hex) ?? run('transport-heavy', l.t, 0.01, UK.black.hex) }));
  runs.forEach((l) => l.r.missing.forEach((c) => ctx.missing.add(c)));
  const arrows = text.arrow === 'both' ? 2 : text.arrow ? 1 : 0;
  const arrowW = arrows ? arrows * 16 + (arrows - 1) * 4 : 0;
  const allCaps = lines.every((l) => l.t === l.t.toUpperCase());
  const top = allCaps ? 2.8 : 2.5, bottom = allCaps ? 1.2 : 1.5;
  const inner = Math.max(arrowW, ...runs.map((l) => l.r.w)) + 2 * SIDE;
  const w = inner + 2 * BORDER;
  const textH = runs.reduce((s, l) => s + TILE + l.gap, 0);
  const h = BORDER + top + textH + (arrows ? 8 + (lines.length ? 2 : 0) : 0) + bottom + BORDER;
  const nodes: Node[] = [path(rrect(0, 0, w, h, 3), UK.black.hex), path(rrect(BORDER, BORDER, w - 2 * BORDER, h - 2 * BORDER, 1.5), UK.white.hex)];
  const tiles: Box[] = [];
  let y = BORDER + top;
  for (const l of runs) {
    y += l.gap;
    const x = (w - l.r.w) / 2;
    nodes.push(l.r.draw(x, y + BASE));
    tiles.push({ x, y, w: l.r.w, h: TILE, prop: 'plate', str: l.t });
    y += TILE;
  }
  if (arrows) {
    y += lines.length ? 2 : 0;
    const x = (w - arrowW) / 2;
    const right = (at: number) => group(`translate(${num(2 * at + 16)} 0) scale(-1 1)`, [path(arrowPath(at, y), UK.black.hex)]);
    if (text.arrow !== 'right') nodes.push(path(arrowPath(x, y), UK.black.hex));
    if (text.arrow === 'right') nodes.push(right(x));
    if (text.arrow === 'both') nodes.push(right(x + 20));
  }
  return { w, h, nodes, tiles };
}

export function plateText(sign: Official, o: OfficialDoc, strict: boolean): PlateText | null {
  if (!strict && o.own.trim()) return { groups: [o.own.split('\n').filter((l) => l.trim())], arrow: '' };
  return sign.shape === 'circle' ? circlePlate(o) : warningPlate(sign.group, o);
}

export function layoutOfficial(doc: UkDoc, strict: boolean): Scene & { missing: string[] } {
  const o = doc.official;
  const sign = officialFor(o);
  const main = signSize(sign, o);
  const xh = plateXh(sign, o);
  const sw = xh / 4;
  const gap = 2 * sw;
  const ctx = { missing: new Set<string>(), tiles: [] as Box[] };
  const issues: Issue[] = [];

  interface Part { w: number; h: number; draw: (x: number, y: number) => Node[] }
  const parts: Part[] = [];
  const own = ownWords(sign, o, strict);
  const mainArt = art(sign, main.w, { ...own, missing: ctx.missing, force: FORCE.on });
  if (!mainArt) issues.push({ level: 'info', title: 'Fetching the artwork', detail: 'The drawing appears as soon as it has loaded.' });
  const unit = main.w / sign.vw;
  parts.push({
    w: main.w, h: main.h,
    draw: (x, y) => {
      ctx.tiles.push(...wordTiles(sign, own.words, own.align).map((t) => ({ ...t, x: x + t.x * unit, y: y + t.y * unit, w: t.w * unit, h: t.h * unit })));
      return [group(`translate(${num(x)} ${num(y)})`, mainArt ? pieces(mainArt) : [])];
    },
  });

  // Only the second plates this sign may carry.
  const extras = o.extra.map(byCode).filter((s): s is Official => !!s && (EXTRA[sign.group] ?? []).some((c) => s.group === c.replace(/A$/, '') || s.code.startsWith(c)));
  extras.forEach((e, i) => {
    const h = (EXTRA_SW[e.group] ?? 31) * sw;
    const w = (h * e.vw) / e.vh;
    const nodes = art(e, w);
    parts.push({ w, h, draw: (x, y) => [part(`extra.${i}`, [group(`translate(${num(x)} ${num(y)})`, nodes ?? [])])] });
  });

  const text = plateText(sign, o, strict);
  if (text && (text.groups.length || text.arrow)) {
    const p = plate(text, ctx, o.font);
    parts.push({
      w: p.w * sw, h: p.h * sw,
      draw: (x, y) => {
        ctx.tiles.push(...p.tiles.map((t) => ({ ...t, x: x + t.x * sw, y: y + t.y * sw, w: t.w * sw, h: t.h * sw, field: 'official.plate' })));
        return [part('official.plate', [group(`translate(${num(x)} ${num(y)}) scale(${+sw.toFixed(6)})`, p.nodes)])];
      },
    });
  }

  const w = Math.max(...parts.map((p) => p.w));
  const h = parts.reduce((s, p) => s + p.h, 0) + gap * (parts.length - 1);
  let y = 0;
  const nodes = parts.flatMap((p) => { const out = p.draw((w - p.w) / 2, y); y += p.h + gap; return out; });

  const specs: [string, string][] = [
    ['Diagram', sign.code],
    [bySize(sign) ? 'Sign height' : 'Sign width', `${+main.size.toFixed(1)} mm`],
    ['Overall', `${Math.round(w)} × ${Math.round(h)} mm`],
    ...(text ? [['Plate x-height', `${xh} mm`], ['Plate stroke width', `${+sw.toFixed(2)} mm`]] as [string, string][] : []),
  ];
  return { w, h, unitMm: 1, unit: 'mm', nodes, tiles: ctx.tiles, specs, issues, missing: [...ctx.missing] };
}

/** What a plate's distance must look like (Schedule 18). */
export const badDistance = (text: PlateText) => text.groups.flat().flatMap((l) => {
  const m = /(?:^|for )((?:\d|[½¼¾⅓⅔]).*)$/.exec(l);
  return m && /yd|yard|mile|^\d+ ?m$|km|metre/.test(m[1]) && !DISTANCE.test(m[1]) ? [m[1]] : [];
});

export const permittedPlates = (sign: Official) => (sign.shape === 'circle' ? CIRCLE[sign.group]?.plates.length ?? 0 : WARNING[sign.group]?.length ?? 0);

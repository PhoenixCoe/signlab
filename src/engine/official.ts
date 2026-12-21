/**
 * A sign from the DfT's own artwork, with the plates the law lets it carry. Design units are millimetres.
 * The artwork is never redrawn; plates are set in Transport Heavy to the margins of the plate drawings.
 */
import index from '../data/signs/index.json';
import { UK } from './colors';
import { run } from './fonts';
import { ownRun } from './own';
import { rrect, num } from './geom';
import type { OfficialDoc, UkDoc } from './model';
import { CIRCLE, circlePlate, DISTANCE, EXTRA, WARNING, warningPlate, type PlateText } from './plates';
import { group, part, path, type Box, type Issue, type Node, type Scene } from './scene';
import { clusters } from './parts';
import { mul, parseTransform } from './path';

export type Shape = 'triangle' | 'circle' | 'octagon' | null;
export interface Official { id: string; category: string; code: string; name: string; vw: number; vh: number; group: string; sizes: number[] | null; shape: Shape }
type Row = [string, string, string, string, string, number, number, string, number[] | null, Shape];

export const OFFICIAL: Official[] = (index as unknown as Row[])
  .filter((e) => e[1] === 'uk' && e[2].startsWith('dft-'))
  .map(([id, , category, code, name, vw, vh, grp, sizes, shape]) => ({ id, category, code, name, vw, vh, group: grp, sizes, shape }));
const BY_ID = new Map(OFFICIAL.map((s) => [s.id, s]));
export const officialById = (id: string) => BY_ID.get(id);
export const byCode = (code: string) => OFFICIAL.find((s) => s.code === code);
export const officialFor = (o: OfficialDoc) => BY_ID.get(o.id) ?? byCode(o.id) ?? byCode('545')!;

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
    const list = await file(sign.category);
    registerArtwork(id, list[Number(id.slice(id.lastIndexOf('-') + 1))]);
  }));
}
/** The artwork a description needs: its sign and any second plates. */
export const artworkFor = (o: OfficialDoc) => [officialFor(o), ...o.extra.map(byCode)].flatMap((s) => (s ? [s.id] : []));

/** The paths of one piece of artwork, scaled so that its view box becomes `width` units wide. */
export function art(sign: Official, width: number): Node[] | null {
  const svg = ART.get(sign.id);
  if (!svg) return null;
  const inner = /<g transform="([^"]+)">/.exec(svg)?.[1] ?? '';
  const nodes: Node[] = [...svg.matchAll(/<path ([^>]*?)\/?>/g)].map(([, attrs]) => {
    const get = (n: string) => new RegExp(`(?:^|\\s)${n}="([^"]*)"`).exec(attrs)?.[1];
    return { k: 'path', d: get('d') ?? '', fill: get('fill') ?? '#000000', rule: get('fill-rule') === 'evenodd' ? 'evenodd' : undefined };
  });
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
  const fallback = sign.shape ? sign.sizes!.includes(600) ? 600 : sign.sizes!.includes(750) ? 750 : sign.sizes![0] : 600;
  const size = o.size > 0 ? o.size : fallback;
  const k = sign.shape ? size / sign.vh : size / sign.vw;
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
    tiles.push({ x, y, w: l.r.w, h: TILE });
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
  const mainArt = art(sign, main.w);
  if (!mainArt) issues.push({ level: 'info', title: 'Fetching the artwork', detail: 'The drawing appears as soon as it has loaded.' });
  parts.push({ w: main.w, h: main.h, draw: (x, y) => [group(`translate(${num(x)} ${num(y)})`, mainArt ? pieces(mainArt) : [])] });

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
        ctx.tiles.push(...p.tiles.map((t) => ({ x: x + t.x * sw, y: y + t.y * sw, w: t.w * sw, h: t.h * sw, field: 'official.plate' })));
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
    [sign.shape ? 'Sign height' : 'Sign width', `${+main.size.toFixed(1)} mm`],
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

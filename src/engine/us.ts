/** US sign layouts (MUTCD 11th Edition). Lengths are inches. */
import shapes from '../data/us-shapes.json';
import { US } from './colors';
import { run, atlasFor, type FontId } from './fonts';
import { rrect, poly, num, type Pt } from './geom';
import { path, move, group, part, type Node, type Scene, type Box } from './scene';
import type { UsDoc, Interchange, ShieldKind, ArrowDir } from './model';
import { ownRun } from './own';

type Art = { width: number; height: number; paths: { d: string; fill: string; box: number[] }[]; legend?: { d: string; fill: string; box: number[] }[] };
const ART = shapes as unknown as Record<'M1_1' | 'M1_4' | 'M1_5' | 'R2_1' | 'D1_1', Art>;

/** Minimum sizes by interchange class: Table 2E-2 (expressway) and 2E-4 (freeway). Inches. */
export const LETTERS = {
  expressway: {
    upper: { majorA: 20, majorB: 16, intermediate: 13.333, minor: 10.667, overhead: 16 },
    distance: { majorA: 18, majorB: 15, intermediate: 12, minor: 10, overhead: 15 },
    words: { majorA: 12, majorB: 10, intermediate: 10, minor: 8, overhead: 10 },
    cardinal: { majorA: 15, majorB: 12, intermediate: 12, minor: 10, overhead: 12 },
  },
  freeway: {
    upper: { majorA: 20, majorB: 20, intermediate: 16, minor: 13.333, overhead: 16 },
    distance: { majorA: 18, majorB: 18, intermediate: 15, minor: 12, overhead: 15 },
    words: { majorA: 12, majorB: 12, intermediate: 12, minor: 10, overhead: 12 },
    cardinal: { majorA: 18, majorB: 15, intermediate: 15, minor: 10, overhead: 15 },
  },
} satisfies Record<string, Record<string, Record<Interchange, number>>>;

export interface UsFacts { capHeight: number; minCap: number; shrunk?: string; overflow?: boolean }
interface Out { w: number; h: number; nodes: Node[]; tiles: Box[]; picks?: Box[]; facts: UsFacts; border: number; radius: number; bg: string; fg: string; series: FontId }

const missing = new Set<string>();
const text = (font: FontId, s: string, cap: number, fill: string, space = cap, own?: string) => {
  const r = ownRun(own, s, cap, fill, space) ?? run(font, s, cap / 1000, fill, { space: (space / cap) * 1000 });
  r.missing.forEach((c) => missing.add(c));
  return { ...r, cap, at: (x: number, baseline: number, tiles?: Box[]) => { tiles?.push({ x, y: baseline - cap, w: r.w, h: cap, str: s }); return r.draw(x, baseline); } };
};

/** Notes which editor field the lettering added since `start` comes from. */
const mark = (tiles: Box[], start: number, field: string, prop: string) => { for (let i = start; i < tiles.length; i++) tiles[i] = { ...tiles[i], field, prop }; };

const up = (v: number, step: number) => Math.ceil(v / step - 1e-6) * step;
const corner = (w: number, h: number) => Math.min(12, Math.round((Math.min(w, h) / 8) * 2) / 2);

/** Light legend and border on a dark sign: the border runs to the edge. */
const darkPanel = (w: number, h: number, bg: string, border: number, r = corner(w, h), edge: string = US.white.hex): Node[] => [
  path(rrect(0, 0, w, h, r), edge), path(rrect(border, border, w - 2 * border, h - 2 * border, Math.max(0, r - border)), bg),
];
/** Dark legend and border on a light sign: the border is set in from the edge. */
const lightPanel = (w: number, h: number, bg: string, inset: number, border: number, r: number, ink: string = US.black.hex): Node[] => [
  path(rrect(0, 0, w, h, r), bg),
  path(rrect(inset, inset, w - 2 * inset, h - 2 * inset, Math.max(0, r - inset)), ink),
  path(rrect(inset + border, inset + border, w - 2 * (inset + border), h - 2 * (inset + border), Math.max(0, r - inset - border)), bg),
];

const artNodes = (paths: Art['paths'], map: Record<string, string> = {}) =>
  paths.map((p) => path(p.d, map[p.fill] ?? ({ white: US.white.hex, black: US.black.hex, red: US.red.hex, blue: US.blue.hex } as Record<string, string>)[p.fill] ?? p.fill));

/* ───────────── route shields ───────────── */
export function shield(kind: ShieldKind, number: string, size: number, own?: string): { w: number; h: number; nodes: Node[] } {
  const art = ART[kind === 'interstate' ? 'M1_1' : kind === 'us' ? 'M1_4' : 'M1_5'];
  const digits = number.length;
  // Three-digit shields are wider: 45 x 36 in place of 36 x 36.
  const wide = digits > 2 ? 1.25 : 1;
  const k = size / 24;
  const cap = kind === 'interstate' ? 11 : 12;
  const baseline = kind === 'state' ? 18 : 17.5;
  const max = (kind === 'interstate' ? 17.6 : kind === 'us' ? 20.3 : 14) * wide;
  let font: FontId = kind === 'state' ? 'fhwa-c' : 'fhwa-d';
  let r = text(font, number, cap, kind === 'interstate' ? US.white.hex : US.black.hex);
  if (r.w > max) { font = font === 'fhwa-d' ? 'fhwa-c' : 'fhwa-b'; r = text(font, number, cap, kind === 'interstate' ? US.white.hex : US.black.hex); }
  if (r.w > max && font !== 'fhwa-b') r = text('fhwa-b', number, cap, kind === 'interstate' ? US.white.hex : US.black.hex);
  if (own) r = text(font, number, cap, kind === 'interstate' ? US.white.hex : US.black.hex, cap, own);
  // A lettering of the user's own has no narrower series to fall back on, so it is condensed to fit.
  const fit = own ? Math.min(1, max / r.w) : 1;
  const x = (24 * wide - r.w * fit) / 2;
  return {
    w: 24 * k * wide, h: 24 * k,
    nodes: [group(`scale(${num(k)})`, [group(`scale(${wide} 1)`, artNodes(art.paths)),
      fit === 1 ? r.at(x, baseline) : group(`translate(${num(x)} ${num(baseline)}) scale(${+fit.toFixed(5)} 1)`, [r.at(0, 0)])])],
  };
}

/* ───────────── arrows ───────────── */
const ANGLE: Record<ArrowDir, number> = { left: 0, 'up-left': 45, up: 90, 'up-right': 135, right: 180, down: 270 };
/** The arrow from the FHWA D-series sheet (9 x 6), turned to the direction wanted. */
export function guideArrow(cx: number, cy: number, length: number, dir: ArrowDir, fill: string): Node {
  const art = ART.D1_1;
  return group(`translate(${num(cx)} ${num(cy)}) rotate(${ANGLE[dir]}) scale(${num(length / art.width)}) translate(${-art.width / 2} ${-art.height / 2})`,
    art.paths.map((p) => path(p.d, fill)));
}
const arrowExtent = (length: number, dir: ArrowDir) => {
  const h = (length * 6) / 9;
  const a = (ANGLE[dir] * Math.PI) / 180;
  return { w: Math.abs(length * Math.cos(a)) + Math.abs(h * Math.sin(a)), h: Math.abs(length * Math.sin(a)) + Math.abs(h * Math.cos(a)) };
};

/** Cardinal direction: the first letter is larger than the rest. */
function cardinal(font: FontId, word: string, first: number, fill: string, own?: string) {
  const w = word.trim().toUpperCase();
  const rest = Math.round(first * 0.8);
  const a = text(font, w.slice(0, 1), first, fill, first, own), b = text(font, w.slice(1), rest, fill, rest, own);
  const gap = first * 0.04;
  return {
    w: w ? a.w + gap + b.w : 0, cap: first,
    at: (x: number, baseline: number, tiles: Box[]) => [a.at(x, baseline, tiles), b.at(x + a.w + gap, baseline, tiles)],
  };
}

const lines = (s: string) => s.split('\n').map((v) => v.trim()).filter(Boolean);
export const guideBorder = (w: number, h: number) => (w >= 240 && h >= 120 ? 2.5 : w > 120 || h > 72 ? 2 : 1.25);

/* ───────────── freeway / expressway guide sign ───────────── */
function guide(doc: UsDoc): Out {
  const T = LETTERS[doc.roadClass];
  const minCap = T.upper[doc.interchange];
  const cap = doc.override.capHeight ?? minCap;
  const scale = cap / minCap;
  const bg = doc.override.bg ?? US.green.hex, fg = doc.override.fg ?? US.white.hex;
  const own = (part: string) => doc.fonts?.[part];
  const names = lines(doc.dests).map((n) => text(doc.series, n, cap, fg, cap, own('dests')));
  const big = doc.interchange === 'majorA' || doc.interchange === 'majorB';
  const shieldH = big ? 48 : 36;
  const cardCap = T.cardinal[doc.interchange] * scale;
  const row = doc.shields.filter((s) => s.number.trim()).map((s) => ({ s: shield(s.kind, s.number.trim(), shieldH, s.font), c: s.dir ? cardinal(doc.series, s.dir, cardCap, fg, s.font) : null, field: `shields.${doc.shields.indexOf(s)}` }));
  const rowW = row.reduce((a, r, i) => a + r.s.w + (r.c ? 12 + r.c.w : 0) + (i ? 18 : 0), 0);
  const num_ = T.distance[doc.interchange] * scale, word = T.words[doc.interchange] * scale;

  const [value, ...rest] = doc.distance.trim().split(/\s+/);
  const unit = rest.join(' ');
  const dv = doc.bottom === 'distance' && value ? text(doc.series, value, num_, fg, num_, own('distance')) : null;
  const du = doc.bottom === 'distance' && unit ? text(doc.series, unit, word, fg, word, own('distance')) : null;
  const distW = (dv?.w ?? 0) + (du ? word + du.w : 0);

  const exitOnly = doc.bottom === 'exitonly';
  const ex = exitOnly ? [text(doc.series, 'EXIT', word, US.black.hex, word, own('bottom')), text(doc.series, 'ONLY', word, US.black.hex, word, own('bottom'))] : null;
  const arrowLen = cap * 1.75;
  const ar = doc.bottom === 'arrow' ? arrowExtent(arrowLen, doc.arrow) : null;

  const side = cap;
  const contentW = Math.max(rowW, ...names.map((n) => n.w), distW + 0, ar ? ar.w + cap : 0, ex ? ex[0].w + ex[1].w + cap * 2.5 : 0, 48);

  // Vertical stack: interline space is 3/4 of the average capital height of the two lines.
  type Block = { h: number; cap: number; draw: (y: number, W: number, out: { nodes: Node[]; tiles: Box[]; picks: Box[] }) => void };
  const blocks: Block[] = [];
  if (row.length) blocks.push({ h: shieldH, cap, draw: (y, W, o) => {
    let x = (W - rowW) / 2;
    row.forEach((r) => {
      o.picks.push({ x, y, w: r.s.w, h: shieldH, field: r.field });
      const drawn: Node[] = [move(x, y, r.s.nodes)]; x += r.s.w;
      const start = o.tiles.length;
      if (r.c) { x += 12; drawn.push(...r.c.at(x, y + shieldH / 2 + r.c.cap / 2, o.tiles)); x += r.c.w; }
      o.nodes.push(part(r.field, drawn));
      mark(o.tiles, start, r.field, 'dir');
      x += 18;
    });
  } });
  names.forEach((n, i) => blocks.push({ h: cap, cap, draw: (y, W, o) => { o.nodes.push(part(`dests.${i}`, [n.at((W - n.w) / 2, y + cap, o.tiles)])); mark(o.tiles, o.tiles.length - 1, `dests.${i}`, 'name'); } }));
  if (dv) blocks.push({ h: num_, cap: num_, draw: (y, W, o) => {
    const x = (W - distW) / 2, start = o.tiles.length;
    const drawn = [dv.at(x, y + num_, o.tiles)];
    if (du) drawn.push(du.at(x + dv.w + word, y + num_, o.tiles));
    o.nodes.push(part('distance', drawn));
    mark(o.tiles, start, 'distance', 'distance');
  } });
  if (ar) blocks.push({ h: ar.h, cap, draw: (y, W, o) => {
    const cx = doc.arrow === 'up-left' || doc.arrow === 'left' ? side + ar.w / 2 : W - side - ar.w / 2;
    o.picks.push({ x: cx - ar.w / 2, y, w: ar.w, h: ar.h, field: 'bottom' });
    o.nodes.push(part('arrow.bottom', [guideArrow(cx, y + ar.h / 2, arrowLen, doc.arrow, fg)]));
  } });

  const top = row.length ? shieldH * 0.5 : cap;
  const gap = (i: number) => (i ? 0.75 * ((blocks[i - 1].cap + blocks[i].cap) / 2) : 0);
  const stackH = blocks.reduce((a, b, i) => a + b.h + gap(i), 0);
  const panelH = ex ? 36 : 0;
  let border = 2;
  const rawW = contentW + 2 * side;
  const rawH = top + stackH + (ex ? cap * 0.75 + panelH : cap);
  border = guideBorder(rawW + 4, rawH + 4);
  const W = up(rawW + 2 * border, 6), H = up(rawH + 2 * border, 6);
  const r = corner(W, H);
  const out = { nodes: darkPanel(W, H, bg, border, r), tiles: [] as Box[], picks: [] as Box[] };
  const spare = H - (rawH + 2 * border);
  let y = border + top + spare / 2;
  blocks.forEach((b, i) => { y += gap(i); b.draw(y, W, out); y += b.h; });
  if (ex) {
    const py = H - border - panelH;
    const panel: Node[] = [path(rrect(border, py, W - 2 * border, panelH, Math.max(0, r - border)), US.yellow.hex), path(rrect(border, py, W - 2 * border, panelH / 2, 0), US.yellow.hex)];
    const al = word * 2;
    const total = ex[0].w + ex[1].w + al * 0.67 + word * 2;
    let x = (W - total) / 2;
    const base = py + panelH / 2 + word / 2;
    panel.push(ex[0].at(x, base, out.tiles)); x += ex[0].w + word;
    panel.push(guideArrow(x + al / 3, py + panelH / 2, al, 'down', US.black.hex)); x += al * 0.67 + word;
    panel.push(ex[1].at(x, base, out.tiles));
    out.nodes.push(part('bottom', panel));
    out.picks.push({ x: border, y: py, w: W - 2 * border, h: panelH, field: 'bottom' });
    mark(out.tiles, out.tiles.length - 2, 'bottom', 'bottom');
  }

  let w = W, h = H, nodes = out.nodes, tiles = out.tiles, picks = out.picks;
  if (doc.exit.on && doc.exit.number.trim()) {
    const p = exitPlaque(doc);
    const pw = p.w, ph = p.h;
    w = Math.max(W, pw);
    const px = doc.exit.side === 'right' ? w - pw : 0;
    const sx = (w - W) / 2;
    h = H + ph;
    nodes = [part('exit', [move(px, 0, p.nodes)]), move(sx, ph, out.nodes)];
    tiles = [...p.tiles.map((t) => ({ ...t, x: t.x + px, field: 'exit', prop: 'number' })), ...out.tiles.map((t) => ({ ...t, x: t.x + sx, y: t.y + ph }))];
    picks = [{ x: px, y: 0, w: pw, h: ph, field: 'exit' }, ...out.picks.map((t) => ({ ...t, x: t.x + sx, y: t.y + ph }))];
  }
  return { w, h, nodes, tiles, picks, facts: { capHeight: cap, minCap }, border, radius: r, bg, fg, series: doc.series };
}

/** Exit number plaque (E1-5P family): 30 in tall, 54 in with a LEFT panel. */
function exitPlaque(doc: UsDoc) {
  const num_ = doc.exit.number.trim().toUpperCase();
  const digits = num_.replace(/\D/g, '').length;
  const left = doc.exit.side === 'left';
  const own = doc.fonts?.exit;
  const a = text(doc.series, 'EXIT', 10, US.white.hex, 10, own), b = text(doc.series, num_, 15, US.white.hex, 15, own);
  const min = digits >= 3 ? 132 : 114;
  const w = up(Math.max(min, a.w + 10 + b.w + 20), 6), h = left ? 54 : 30;
  const tiles: Box[] = [];
  const nodes = darkPanel(w, h, US.green.hex, 1.25, 3);
  if (left) {
    const l = text(doc.series, 'LEFT', 10, US.black.hex, 10, own);
    nodes.push(path(rrect(1.25, 1.25, w - 2.5, 24, 1.75), US.yellow.hex), l.at((w - l.w) / 2, 1.25 + 12 + 5, tiles));
  }
  const base = h - 15 + 7.5;
  const x = (w - (a.w + 10 + b.w)) / 2;
  nodes.push(a.at(x, base, tiles), b.at(x + a.w + 10, base, tiles));
  return { w, h, nodes, tiles };
}

/* ───────────── conventional road destination sign (D1 series) ───────────── */
function conventional(doc: UsDoc): Out {
  const cap = doc.override.capHeight ?? 6;
  const fg = doc.override.fg ?? US.white.hex, bg = doc.override.bg ?? US.green.hex;
  const rows = doc.lines.filter((l) => l.name.trim()).map((l) => ({ l, n: text('fhwa-d', l.name.trim(), cap, fg, cap, l.font), d: l.distance.trim() ? text('fhwa-d', l.distance.trim(), cap, fg, cap, l.font) : null }));
  const k = cap / 6, al = 9 * k, margin = 7 * k, gap = 6 * k, edge = 0.75;
  const nameW = Math.max(24, ...rows.map((r) => r.n.w));
  const distW = Math.max(0, ...rows.map((r) => r.d?.w ?? 0));
  const W = up(margin * 2 + al + gap + nameW + (distW ? gap + distW : 0), 6);
  const field = (rows.length > 1 ? 15 : 18) * k;
  const H = rows.length * field + Math.max(0, rows.length - 1) * edge || 18;
  const r = 1.5;
  const nodes: Node[] = [path(rrect(0, 0, W, H, r), US.white.hex)];
  const tiles: Box[] = [];
  const picks: Box[] = [];
  rows.forEach((row, i) => {
    const y = i * (field + edge);
    picks.push({ x: edge, y: y + edge, w: W - 2 * edge, h: field - 2 * edge, field: `lines.${doc.lines.indexOf(row.l)}` });
    nodes.push(path(rrect(edge, y + edge, W - 2 * edge, field - 2 * edge, r - edge), bg));
    const base = y + field / 2 + cap / 2, cy = y + field / 2;
    const rightArrow = row.l.arrow === 'right';
    const id = `lines.${doc.lines.indexOf(row.l)}`;
    nodes.push(part(`arrow.${id}`, [guideArrow(rightArrow ? W - margin - al / 2 : margin + al / 2, cy, al, row.l.arrow, fg)]));
    const first = tiles.length;
    const drawn = [row.n.at(rightArrow ? margin : margin + al + gap, base, tiles)];
    mark(tiles, first, id, 'name');
    const second = tiles.length;
    if (row.d) drawn.push(row.d.at(rightArrow ? W - margin - al - gap - row.d.w : W - margin - row.d.w, base, tiles));
    mark(tiles, second, id, 'distance');
    nodes.push(part(id, drawn));
  });
  return { w: W, h: H, nodes, tiles, picks, facts: { capHeight: cap, minCap: 6 }, border: edge, radius: r, bg, fg, series: 'fhwa-d' };
}

/* ───────────── street name sign (D3-1) ───────────── */
function street(doc: UsDoc): Out {
  const cap = doc.override.capHeight ?? 6;
  const fg = doc.override.fg ?? US.white.hex, bg = doc.override.bg ?? US.green.hex;
  const s = doc.street;
  const small = cap / 2;
  const own = doc.fonts?.street;
  const name = text('fhwa-d', s.name.trim() || ' ', cap, fg, cap, own);
  const suffix = s.suffix.trim() ? text('fhwa-d', s.suffix.trim(), small, fg, small, own) : null;
  const block = s.block.trim() ? text('fhwa-d', s.block.trim(), small, fg, small, own) : null;
  const tail = Math.max(suffix?.w ?? 0, block?.w ?? 0);
  const margin = cap / 2;
  const W = up(margin * 2 + name.w + (tail ? cap / 3 + tail : 0), 6);
  const H = cap * 2;
  const border = 0.5, r = 1.5;
  const nodes = darkPanel(W, H, bg, border, r);
  const tiles: Box[] = [];
  const base = H / 2 + cap / 2;
  const x = (W - (name.w + (tail ? cap / 3 + tail : 0))) / 2;
  const words: Node[] = [name.at(x, base, tiles)];
  mark(tiles, 0, 'street', 'name');
  const tx = x + name.w + cap / 3;
  if (block) { words.push(block.at(tx, base - cap + small, tiles)); mark(tiles, tiles.length - 1, 'street', 'block'); }
  if (suffix) { words.push(suffix.at(tx, block ? base : base - cap + small, tiles)); mark(tiles, tiles.length - 1, 'street', 'suffix'); }
  nodes.push(part('street', words));
  return { w: W, h: H, nodes, tiles, facts: { capHeight: cap, minCap: 6 }, border, radius: r, bg, fg, series: 'fhwa-d' };
}

/* ───────────── route marker assembly ───────────── */
function marker(doc: UsDoc): Out {
  const m = doc.marker;
  const interstate = m.kind === 'interstate';
  const plateBg = interstate ? US.blue.hex : US.white.hex, ink = interstate ? US.white.hex : US.black.hex;
  const s = shield(m.kind, m.number.trim() || '1', 24, doc.fonts?.marker);
  const W = Math.max(24, s.w);
  const nodes: Node[] = [];
  const tiles: Box[] = [];
  let y = 0;
  const gap = 1;
  if (m.dir.trim()) {
    const c = cardinal('fhwa-d', m.dir, 7, ink, doc.fonts?.marker);
    const fit = Math.min(1, (W - 3) / c.w);
    const panel = interstate ? darkPanel(W, 12, plateBg, 0.375, 1.5) : lightPanel(W, 12, plateBg, 0.375, 0.375, 1.5);
    const t: Box[] = [];
    const word = c.at(0, 0, t);
    nodes.push(part('marker.dir', [...panel, group(`translate(${num((W - c.w * fit) / 2)} ${num(9.5)}) scale(${num(fit)} 1)`, word)]));
    tiles.push({ x: (W - c.w * fit) / 2, y: 2.5, w: c.w * fit, h: 7, field: 'marker.dir', prop: 'dir', str: m.dir });
    y = 12 + gap;
  }
  nodes.push(part('marker', [move((W - s.w) / 2, y, s.nodes)]));
  y += s.h;
  if (m.arrow !== 'none') {
    y += gap;
    const panel = interstate ? darkPanel(21, 15, plateBg, 0.375, 1.5) : lightPanel(21, 15, plateBg, 0.375, 0.375, 1.5);
    nodes.push(part('arrow.marker', [move((W - 21) / 2, y, [...panel, guideArrow(10.5, 7.5, 13, m.arrow, ink)])]));
    y += 15;
  }
  return { w: W, h: y, nodes, tiles, facts: { capHeight: 7, minCap: 6 }, border: 0.375, radius: 1.5, bg: plateBg, fg: ink, series: 'fhwa-d' };
}

/* ───────────── speed limit (R2-1) ───────────── */
export const SPEED_SIZES: Record<string, string> = {
  '18x24': 'Minimum', '24x30': 'Conventional road, single lane', '30x36': 'Conventional road, multi-lane',
  '36x48': 'Expressway', '48x60': 'Freeway',
};
function speed(doc: UsDoc): Out {
  const [W, H] = doc.speed.size.split('x').map(Number);
  const art = ART.R2_1;
  const words = art.paths.filter((p) => p.box[2] < 20);
  const k = Math.min(W / 24, H / 30);
  const inset = 0.375 * k, border = 0.625 * k, r = 1.5 * k;
  const nodes = lightPanel(W, H, US.white.hex, inset, border, r);
  const ox = (W - 24 * k) / 2, oy = (H - 30 * k) / 2;
  const v = text('fhwa-d', doc.speed.value.trim() || '25', 10, US.black.hex, 10, doc.fonts?.speed);
  const fit = Math.min(1, 20 / v.w);
  nodes.push(move(ox, oy, [group(`scale(${num(k)})`, [
    ...artNodes(words),
    part('speed', [group(`translate(${num(12 - (v.w * fit) / 2)} 26) scale(${num(fit)} 1)`, [v.at(0, 0)])]),
  ])]));
  const tiles: Box[] = [{ x: ox + (12 - (v.w * fit) / 2) * k, y: oy + 16 * k, w: v.w * fit * k, h: 10 * k, field: 'speed', prop: 'value', str: doc.speed.value }];
  return { w: W, h: H, nodes, tiles, facts: { capHeight: 4 * k, minCap: 4 * k }, border, radius: r, bg: US.white.hex, fg: US.black.hex, series: 'fhwa-e' };
}

/** Widest series that fits, narrowing E → D → C → B as the FHWA layouts do. */
function fitSeries(words: string[], cap: number, room: (i: number) => number, own?: string) {
  const order: FontId[] = ['fhwa-e', 'fhwa-d', 'fhwa-c', 'fhwa-b'];
  const make = (f: FontId) => words.map((t) => text(f, t, cap, US.black.hex, cap * 0.7, own));
  if (own) {
    const runs = make('fhwa-d');
    return { font: 'fhwa-d' as FontId, runs, overflow: runs.some((r, i) => r.w > room(i)) };
  }
  for (const f of order) {
    const runs = make(f);
    if (runs.every((r, i) => r.w <= room(i))) return { font: f, runs, overflow: false };
  }
  return { font: 'fhwa-b' as FontId, runs: make('fhwa-b'), overflow: true };
}

/* ───────────── word-message regulatory sign ───────────── */
function regulatory(doc: UsDoc): Out {
  const W = doc.word.size;
  const words = lines(doc.word.text.toUpperCase());
  const cap = doc.override.capHeight ?? Math.round(W / 6);
  const k = W / 30, inset = 0.5 * k, border = 0.75 * k, r = 1.875 * k;
  const own = doc.fonts?.word;
  const fit = fitSeries(words, cap, () => W - 2 * (inset + border) - cap, own);
  const gap = cap * 0.75;
  const block = words.length * cap + (words.length - 1) * gap;
  const H = Math.max(W, up(block + 2 * cap + 2 * (inset + border), 6));
  const bg = doc.override.bg ?? US.white.hex, fg = doc.override.fg ?? US.black.hex;
  const nodes = lightPanel(W, H, bg, inset, border, r, fg);
  const tiles: Box[] = [];
  let y = (H - block) / 2;
  words.forEach((w) => { const t = text(fit.font, w, cap, fg, cap * 0.7, own); nodes.push(part('word', [t.at((W - t.w) / 2, y + cap, tiles)])); mark(tiles, tiles.length - 1, 'word', 'text'); y += cap + gap; });
  return { w: W, h: H, nodes, tiles, facts: { capHeight: cap, minCap: 4, shrunk: fit.font, overflow: fit.overflow }, border, radius: r, bg, fg, series: fit.font };
}

/* ───────────── word-message warning sign (diamond) ───────────── */
function warning(doc: UsDoc): Out {
  const S = doc.word.size;
  const D = S * Math.SQRT2, c = D / 2;
  const words = lines(doc.word.text.toUpperCase());
  const cap = doc.override.capHeight ?? Math.round(S / 7);
  const inset = S <= 30 ? 0.5 : S <= 36 ? 0.625 : 0.875, border = S <= 30 ? 0.75 : S <= 36 ? 0.875 : 1.25, r = S / 16;
  const gap = cap * 0.75;
  const block = words.length * cap + (words.length - 1) * gap;
  const topY = c - block / 2;
  // Width available inside the diamond at the edge of each line that is nearer a point.
  const room = (i: number) => {
    const y0 = topY + i * (cap + gap), y1 = y0 + cap;
    const half = c - (inset + border) * Math.SQRT2 - Math.max(Math.abs(y0 - c), Math.abs(y1 - c));
    return Math.max(1, half * 2 - cap * 0.3);
  };
  const own = doc.fonts?.word;
  const fit = fitSeries(words, cap, room, own);
  const bg = doc.override.bg ?? US.yellow.hex, fg = doc.override.fg ?? US.black.hex;
  const diamond = (d: number, rad: number, fill: string) =>
    path(rrect(d, d, S - 2 * d, S - 2 * d, rad), fill, `translate(${num(c)} ${num(c)}) rotate(45) translate(${num(-S / 2)} ${num(-S / 2)})`);
  const nodes: Node[] = [diamond(0, r, bg), diamond(inset, r - inset, fg), diamond(inset + border, Math.max(0, r - inset - border), bg)];
  const tiles: Box[] = [];
  words.forEach((w, i) => {
    const t = text(fit.font, w, cap, fg, cap * 0.7, own);
    nodes.push(part('word', [t.at(c - t.w / 2, topY + i * (cap + gap) + cap, tiles)]));
    mark(tiles, tiles.length - 1, 'word', 'text');
  });
  return { w: D, h: D, nodes, tiles, facts: { capHeight: cap, minCap: 4, shrunk: fit.font, overflow: fit.overflow }, border, radius: r, bg, fg, series: fit.font };
}

const LAYOUTS = { guide, conventional, street, marker, speed, regulatory, warning };

export function layoutUs(doc: UsDoc): Scene & { missing: string[]; facts: UsFacts } {
  missing.clear();
  const type = doc.type === 'custom' || doc.type === 'free' ? 'guide' : doc.type;
  const o = LAYOUTS[type](doc);
  const only = { street: 'street', marker: 'marker', speed: 'speed', regulatory: 'word', warning: 'word' }[type as string];
  const picks = only ? [{ x: 0, y: 0, w: o.w, h: o.h, field: only }] : o.picks ?? [];
  const mm = (v: number) => Math.round(v * 25.4);
  return {
    w: o.w, h: o.h, unitMm: 25.4, unit: 'in', nodes: o.nodes, tiles: o.tiles, picks, issues: [], missing: [...missing], facts: o.facts,
    specs: [
      ['Width', `${num(Math.round(o.w * 100) / 100)} in (${mm(o.w)} mm)`],
      ['Height', `${num(Math.round(o.h * 100) / 100)} in (${mm(o.h)} mm)`],
      ['Area', `${((o.w * o.h) / 144).toFixed(2)} sq ft`],
      ['Capital height', `${num(Math.round(o.facts.capHeight * 100) / 100)} in`],
      ['Loop height', `${num(Math.round(o.facts.capHeight * 75) / 100)} in`],
      ['Border', `${num(o.border)} in`],
      ['Corner radius', `${num(o.radius)} in`],
      ['Background', o.bg],
      ['Legend', o.fg],
      ['Alphabet', atlasFor(o.series).label],
    ],
  };
}

export { poly, type Pt };

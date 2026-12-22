/**
 * Shared UK drawing rules (TSRGD 2016 Schedule 12, Traffic Signs Manual Chapter 7).
 * All lengths are in stroke widths (a quarter of the x-height). Section numbers refer to Chapter 7.
 */
import { UK, UK_SCHEMES, type Scheme, type UkStatus } from './colors';
import { run, atlasFor, type FontId } from './fonts';
import { SHIPPED_IDS } from './builtin';
import { rrect, bbox, rotatePts, type Pt } from './geom';
import { path, type Node, type Box, type Issue } from './scene';
import { RULES } from './backgrounds';
import { symbolNode, symbolSize, type SymbolId } from './symbols';
import { ownRun, ownShaped } from './own';
import { fontStem } from './shaped';
import { atlasStem } from './stem';
import { segments, normaliseRoutes, hasDescender, hasAccentedCapital } from './uk-text';
import type { Arm, UkDoc } from './model';

/** 2.2: tile 8 sw, baseline 6 below its top. 2.5: sides and top 2.5, bottom 1.5 from tiles, border 1.5. */
export const TILE = 8, BASE = 6, BORDER = 1.5, EDGE = 2.5, TOP = 2.5, BOT = 1.5;

export interface Drawn { nodes: Node[]; tiles: Box[] }
export interface Ctx {
  doc: UkDoc;
  missing: Set<string>;
  issues: Issue[];
  /** Set when Transport Heavy had to be drawn in place of Transport Medium. */
  /** Rounds a length in sw up to the sign's Z step. */
  up: (v: number) => number;
}

export function scheme(status: UkStatus, doc: UkDoc): Scheme {
  const s = { ...UK_SCHEMES[status] };
  if (status === 'cycle' && doc.brown) s.bg = UK.brown.hex;
  if (status === 'pedestrian') {
    const { bg, fg, border } = doc.walking;
    Object.assign(s, { bg, fg, route: fg, border: border ? fg : bg, font: isDark(bg) ? 'transport-medium' : 'transport-heavy' });
  }
  const o = doc.override;
  if (status === doc.status) {
    if (o.bg) s.bg = o.bg;
    if (o.fg) { s.fg = o.fg; s.route = o.fg; }
    if (o.border) s.border = o.border;
  }
  if (o.font) s.font = o.font;
  return s;
}
export const borderSw = (doc: UkDoc) => doc.override.borderSw ?? BORDER;
export const wordSw = (doc: UkDoc) => doc.override.wordSw ?? 2.5;

const DARK: string[] = [UK.green.hex, UK.blue.hex, UK.brown.hex, UK.red.hex, UK.black.hex];
export const isDark = (hex: string) => DARK.includes(hex.toUpperCase());

/** The size of the English line beside a second language of the user's own that is set larger: 1 for a Welsh or Gaelic pair. */
export const englishSize = (doc: UkDoc): number => (doc.lang === 'other' && doc.second.small && doc.second.small > 0 && doc.second.small < 100 ? doc.second.small / 100 : 1);

/**
 * Whether a second-language line is set: Welsh and Gaelic leave out a name that is the same in both, but a language
 * written in an alphabet of its own is drawn even when the letters match, because it looks different.
 */
export const showsSecond = (doc: UkDoc, alt: string | undefined, name: string | undefined): boolean =>
  !!alt && doc.lang !== 'en' && (alt !== name || (doc.lang === 'other' && !!doc.second.font));

export interface Piece { text: string; fill: string; patch?: UkStatus; size?: number; second?: boolean; font?: string; prop?: string }
export interface Line {
  w: number;
  /** Height of the line: the tile, plus a patch or a tall script where present. */
  h: number;
  patch: boolean;
  text: string;
  draw: (x: number, top: number) => Drawn;
}

const isAtlas = (key: string): key is FontId => (SHIPPED_IDS as string[]).includes(key);

/** Text as tile groups in the Transport alphabet, or another drawn alphabet matched to its capital height. */
function setText(ctx: Ctx, font: FontId, text: string, size: number, fill: string) {
  const segs = segments(text, wordSw(ctx.doc));
  const k = (size * 5.6) / (font.startsWith('transport') ? 560 : atlasFor(font).cap);
  const runs = segs.map((s) => {
    const r = run(font, s.t, k, fill);
    r.missing.forEach((c) => ctx.missing.add(c));
    return { r, gap: s.gap * size };
  });
  const w = runs.reduce((a, p) => a + p.gap + p.r.w, 0);
  return {
    w, ascent: BASE * size, descent: (TILE - BASE) * size,
    draw: (x: number, baseline: number): Node[] => {
      let cx = x;
      return runs.map((p) => {
        cx += p.gap;
        const n = p.r.draw(cx, baseline);
        cx += p.r.w;
        return n;
      });
    },
  };
}

/**
 * How much thicker (in design units) a loaded font's strokes must be to match the sign's own alphabet at the
 * same capital height; 0 when the font is as thick already, or its thickness cannot be measured.
 */
export function matchGrow(key: string, alphabet: Scheme['font'], cap: number): number {
  const mine = fontStem(key);
  const theirs = atlasStem(alphabet);
  return mine && theirs > mine ? (theirs - mine) * cap : 0;
}

/** Text in the second language's own font, matched to Transport capitals (5.6 sw), and to its thickness unless told not to. */
function setShaped(ctx: Ctx, key: string, text: string, size: number, fill: string, alphabet?: Scheme['font']) {
  const cap = 5.6 * size;
  const s = ownShaped(key, text, cap, fill, alphabet ? matchGrow(key, alphabet, cap) : 0);
  if (!s) return null;
  s.missing.forEach((c) => ctx.missing.add(c));
  return { w: s.w, ascent: s.ascent, descent: s.descent, draw: (x: number, baseline: number): Node[] => [s.draw(x, baseline)] };
}

/** One line of tiles. Pieces are separated by the 2.5 sw word space. */
export function line(ctx: Ctx, font: Scheme['font'], pieces: Piece[]): Line {
  const gap = wordSw(ctx.doc);
  const parts = pieces.filter((p) => p.text.trim()).map((p) => {
    const size = p.size ?? 1;
    const patch = p.patch ? scheme(p.patch, ctx.doc) : null;
    // A lettering of the user's own: for this element, or for the whole second language.
    const own = p.font || (p.second ? ctx.doc.second.font : '');
    const t = (!own ? null : isAtlas(own) ? setText(ctx, own, p.text, size, p.fill) : setShaped(ctx, own, p.text, size, p.fill, p.second && !p.font && ctx.doc.second.weight !== 'own' ? font : undefined))
      ?? setText(ctx, patch ? patch.font : font, p.text, size, p.fill);
    return { ...p, t, size, scheme: patch };
  });
  // Fig 3-9: patch sides 1, top 1.5, bottom 0 to the tile; 0.5 border only for a dark patch on a dark sign.
  const signBg = scheme(ctx.doc.status, ctx.doc).bg;
  const edgeOf = (s: Scheme | null) => (s && isDark(s.bg) && isDark(signBg) ? 0.5 : 0);
  const anyPatch = parts.some((p) => p.scheme);
  const edge = Math.max(0, ...parts.map((p) => edgeOf(p.scheme)));
  const above = Math.max(anyPatch ? 1.5 + edge : 0, ...parts.map((p) => p.t.ascent + (p.second ? 0.4 : 0) - BASE * p.size));
  const below = Math.max(anyPatch ? edge : 0, ...parts.map((p) => p.t.descent - (TILE - BASE) * p.size));
  const widthOf = (p: (typeof parts)[number]) => p.t.w + (p.scheme ? 2 + 2 * edgeOf(p.scheme) : 0);
  const w = parts.reduce((a, p, i) => a + widthOf(p) + (i ? gap : 0), 0);
  return {
    w, h: TILE + above + below, patch: anyPatch, text: parts.map((p) => p.text).join(' '),
    draw: (x, top) => {
      const nodes: Node[] = [];
      const tiles: Box[] = [];
      const tileTop = top + above;
      let cx = x;
      parts.forEach((p, i) => {
        if (i) cx += gap;
        const h = TILE * p.size;
        const y = tileTop + (TILE - h);
        let tx = cx;
        if (p.scheme) {
          const e = edgeOf(p.scheme);
          const bw = p.t.w + 2;
          if (e) nodes.push(path(rrect(cx, y - 1.5 - e, bw + 2 * e, h + 1.5 + 2 * e, 1.5), UK.white.hex));
          nodes.push(path(rrect(cx + e, y - 1.5, bw, h + 1.5, 1), p.scheme.bg));
          tx = cx + e + 1;
        }
        nodes.push(...p.t.draw(tx, y + BASE * p.size));
        tiles.push({ x: tx, y, w: p.t.w, h, prop: p.prop, str: p.text });
        cx += widthOf(p);
      });
      return { nodes, tiles };
    },
  };
}

export type Align = 'left' | 'centre' | 'right';
export interface Block {
  w: number;
  h: number;
  panel: boolean;
  /** Whether the top and bottom edges are tiles, or the edge of a panel or patch (which changes the clearance). */
  topEdge: 'tile' | 'panel';
  bottomEdge: 'tile' | 'panel';
  descender: boolean;
  lines: number;
  draw: (x: number, y: number, align?: Align) => Drawn;
}

export interface Row { line: Line; gap: number; dx?: number; w?: number }

/** Stack lines with the gap given before each one. A row's dx centres it within its own language. */
export function stackLines(rows: Row[], lead = 0): Block {
  const w = Math.max(0, ...rows.map((r) => r.w ?? r.line.w));
  const h = rows.reduce((a, r, i) => a + r.line.h + (i ? r.gap : 0), lead);
  return {
    w, h, panel: false,
    topEdge: rows[0]?.line.patch ? 'panel' : 'tile',
    bottomEdge: rows[rows.length - 1]?.line.patch ? 'panel' : 'tile',
    descender: hasDescender(rows[rows.length - 1]?.line.text ?? ''),
    lines: rows.length,
    draw: (x, y, align = 'left') => {
      const out: Drawn = { nodes: [], tiles: [] };
      let cy = y + lead;
      rows.forEach((r, i) => {
        if (i) cy += r.gap;
        const rw = r.w ?? r.line.w;
        const shift = align === 'left' ? 0 : align === 'right' ? w - rw : (w - rw) / 2;
        const d = r.line.draw(x + shift + (r.dx ?? 0), cy);
        out.nodes.push(...d.nodes);
        out.tiles.push(...d.tiles);
        cy += r.line.h;
      });
      return out;
    },
  };
}

const split = (s: string) => s.split('\n').map((v) => v.trim()).filter(Boolean);
export const isEmptyArm = (a: Arm) => !split(a.names).length && !a.route.trim();

/** Colour of the second language: 15.5 (Gaelic), 16 (Welsh), or the user's choice for their own language. */
export function secondFill(doc: UkDoc, s: Scheme): string {
  const contrast = isDark(s.bg) ? UK.yellow.hex : UK.green.hex;
  if (doc.lang === 'gd') return contrast;
  if (doc.lang === 'other') return doc.second.colour || (doc.second.style === 'gaelic' ? contrast : s.fg);
  return s.fg;
}

/**
 * The lines of one or more destination names, each with its second-language form.
 * A "|" inside a name breaks it over two lines; those lines are centred and the blocks ranged left (16.2.2).
 */
export function nameRows(ctx: Ctx, s: Scheme, names: string[], alts: string[], tail?: Piece, font?: string): Row[] {
  const { doc } = ctx;
  const own = doc.lang === 'other';
  const secondFirst = doc.lang === 'cy' || doc.lang === 'gd' || (own && doc.second.order === 'above');
  const style = doc.lang === 'gd' || (own && doc.second.style === 'gaelic') ? 'gaelic' : 'welsh';
  const rows: Row[] = [];
  names.forEach((name, i) => {
    const alt = showsSecond(doc, alts[i], name) ? alts[i] : '';
    const language = (text: string, second: boolean): Row[] => {
      const lines = text.split('|').map((v) => v.trim()).filter(Boolean)
        .map((v) => line(ctx, s.font, [{ text: v, fill: second ? secondFill(doc, s) : s.fg, second, font, size: second ? 1 : englishSize(doc), prop: second ? 'alt' : 'names' }]));
      const w = Math.max(0, ...lines.map((l) => l.w));
      return lines.map((l) => ({ line: l, gap: 0, dx: (w - l.w) / 2, w }));
    };
    const primary = language(name, false);
    const second = alt ? language(alt, true) : [];
    const pair = secondFirst ? [...second, ...primary] : [...primary, ...second];
    if (!pair.length) return;
    if (tail && i === names.length - 1) {
      const last = pair[pair.length - 1];
      const joined = line(ctx, s.font, [{ text: name, fill: s.fg, font, prop: 'names' }, tail]);
      pair[pair.length - 1] = { ...last, line: joined, w: joined.w, dx: 0 };
    }
    // 16.2.3: 4 sw between Welsh pairs or names; 15.5 g: 2 sw between Gaelic pairs (3 with an accented capital).
    if (i && doc.lang !== 'en') pair[0].gap = style === 'welsh' ? 4 : hasAccentedCapital(alts[i] ?? '') ? 3 : 2;
    rows.push(...pair);
  });
  return rows;
}

/** Which way a direction points: it decides where the symbol goes and which way it faces. */
export type Facing = -1 | 0 | 1;

/** A cycle route number on its red or blue patch, at 80% of the sign's x-height (P2602.2). */
function cyclePatch(ctx: Ctx, a: Arm, sign: Scheme) {
  const text = a.route.trim();
  if (!text) return null;
  const k = 0.8;
  const number = line(ctx, 'transport-medium', [{ text: a.bracket ? `(${text})` : text, fill: UK.white.hex, size: k, font: a.font, prop: 'route' }]);
  const w = number.w + 3 * k, h = 10.5 * k;
  const fill = a.network === 'regional' ? UK.blue.hex : UK.red.hex;
  return {
    w, h,
    draw: (x: number, y: number): Drawn => {
      const d = number.draw(x + 1.5 * k, y);
      return {
        nodes: [
          path(rrect(x, y, w, h, 1.5 * k), UK.white.hex === sign.bg ? UK.black.hex : UK.white.hex),
          path(rrect(x + 0.5 * k, y + 0.5 * k, w - k, h - k, k), fill), ...d.nodes,
        ],
        tiles: d.tiles,
      };
    },
  };
}

/** The legend with the symbol its background calls for: lorry below, P before, cycle and walker behind. */
function withSymbol(ctx: Ctx, a: Arm, inner: Block, id: SymbolId, s: Scheme, facing: Facing): Block {
  const size = symbolSize(id);
  const art = (x: number, y: number): Drawn => ({
    nodes: [symbolNode(id, x, y, s.fg, facing)],
    tiles: [{ x, y, w: size.w, h: size.h, tag: 'symbol' }],
  });
  const patch = id === 'cycle' ? cyclePatch(ctx, a, s) : null;
  const join = (...parts: Drawn[]): Drawn => ({ nodes: parts.flatMap((p) => p.nodes), tiles: parts.flatMap((p) => p.tiles) });
  const has = inner.lines > 0;
  const gap = has ? 2.5 : 0;

  if (id === 'lorry') {
    // P2805: 0.5 below the legend, 1 under a descender or a route number in brackets.
    const down = !has ? 0 : inner.descender || (a.route.trim() && a.bracket) ? 1 : 0.5;
    const w = Math.max(inner.w, size.w), h = inner.h + down + size.h;
    return {
      ...inner, w, h, bottomEdge: 'panel', descender: false,
      draw: (x, y) => join(inner.draw(x + (w - inner.w) / 2, y, 'centre'), art(x + (w - size.w) / 2, y + inner.h + down)),
    };
  }

  // Everything else sits beside the legend: P before it, the others on the side away from the point.
  const before = id === 'parking' || facing === 1;
  const patchW = patch ? patch.w + 2.5 : 0;
  const side = size.w + patchW;
  const w = inner.w + gap + side, h = Math.max(inner.h, size.h, patch?.h ?? 0);
  const tall = size.h >= inner.h;
  return {
    ...inner, w, h, descender: tall ? false : inner.descender,
    topEdge: tall ? 'panel' : inner.topEdge, bottomEdge: tall ? 'panel' : inner.bottomEdge,
    draw: (x, y, align = 'left') => {
      const lx = before ? x + side + gap : x;
      const sx = before ? x + patchW : x + inner.w + gap;
      const parts = [inner.draw(lx, y + (h - inner.h) / 2, align), art(sx, y + (h - size.h) / 2)];
      if (patch) parts.push(patch.draw(before ? x : sx + size.w + 2.5, y + (h - patch.h) / 2));
      return join(...parts);
    },
  };
}

/**
 * Destination block for one direction: place names, route number, a coloured panel or patch
 * where the route status differs from the sign (3.2, 3.3, 3.7), and any symbol the background needs.
 */
export function block(ctx: Ctx, a: Arm, facing: Facing = 0): Block {
  const { doc } = ctx;
  const sign = scheme(doc.status, doc);
  const own = scheme(a.status, doc);
  const differs = own.bg !== sign.bg;
  const lower = a.status === 'nonprimary' || a.status === 'local';
  // On a goods route sign a motorway or primary number sits on its own patch; nothing gets a panel.
  const goods = doc.status === 'goods';
  const roadClass = goods && (a.status === 'motorway' || a.status === 'primary');
  const cycle = a.status === 'cycle';
  const patch = roadClass || (!goods && !cycle && differs && a.bracket && !lower);
  const panel = !goods && differs && !a.bracket;
  const s = panel ? own : sign;
  const names = split(a.names);
  const alts = doc.lang === 'en' ? [] : split(a.alt);
  const bare = cycle ? '' : normaliseRoutes(a.route.trim());
  const route = bare ? (a.bracket ? `(${bare})` : bare) : '';
  const routePiece: Piece | null = route ? { text: route, fill: patch ? own.route : s.route, patch: patch ? a.status : undefined, font: a.font, prop: 'route' } : null;
  const bilingual = alts.some((v, i) => showsSecond(doc, v, names[i]));
  const inline = !!routePiece && names.length === 1 && !bilingual && !names[0].includes('|');

  const rows = nameRows(ctx, s, names, alts, inline ? routePiece! : undefined, a.font);
  if (routePiece && !inline) {
    const before = rows[rows.length - 1]?.line.text ?? '';
    // Fig 3-16: butted; 0.5 below the line above for a bracketed number or a patch (1 under a descender).
    const gap = !rows.length ? 0 : patch ? (hasDescender(before) ? 1 : 0.5) : a.bracket ? 0.5 : 0;
    rows.push({ line: line(ctx, s.font, [routePiece]), gap });
  }

  const gaelic = doc.lang === 'gd' && alts[0] && alts[0] !== names[0] ? alts[0] : '';
  const legend = stackLines(rows, hasAccentedCapital(gaelic) && !panel ? 0.5 : 0);
  const id = goods ? 'lorry' : RULES[a.status].symbol;
  const inner = id ? withSymbol(ctx, a, legend, id, s, facing) : legend;
  if (!panel || (!rows.length && !id)) return inner;

  // Fig 3-9: panel sides 2.5, top 2.5, bottom 1.5; white 0.5 border only for a dark panel on a dark sign.
  const mod = a.status === 'mod';
  const darkSign = isDark(sign.bg);
  const edge = mod ? 1 + (darkSign ? 0.5 : 0) : isDark(own.bg) && darkSign ? 0.5 : 0;
  const bottom = inner.bottomEdge === 'panel' ? EDGE : BOT;
  const w = inner.w + 2 * (EDGE + edge), h = inner.h + TOP + bottom + 2 * edge;
  const frame = (x: number, y: number): Node[] => {
    if (mod) {
      const white = darkSign ? 0.5 : 0;
      return [
        ...(white ? [path(rrect(x, y, w, h, 3), UK.white.hex)] : []),
        path(rrect(x + white, y + white, w - 2 * white, h - 2 * white, 2.5), UK.red.hex),
        path(rrect(x + white + 1, y + white + 1, w - 2 * (white + 1), h - 2 * (white + 1), 1), own.bg),
      ];
    }
    return edge
      ? [path(rrect(x, y, w, h, 1.5), UK.white.hex), path(rrect(x + edge, y + edge, w - 2 * edge, h - 2 * edge, 1), own.bg)]
      : [path(rrect(x, y, w, h, 1), own.bg)];
  };
  return {
    w, h, panel: true, topEdge: 'panel', bottomEdge: 'panel', descender: false, lines: inner.lines,
    draw: (x, y, align = 'left') => {
      const d = inner.draw(x + EDGE + edge, y + TOP + edge, align);
      return { nodes: [...frame(x, y), ...d.nodes], tiles: d.tiles };
    },
  };
}

/**
 * The standard arrow (Fig 4-4, checked against DfT artwork): 16 sw long, 8 sw wide,
 * 4 sw point, 4 sw barb, 8/3 sw shaft. Returned pointing up with its tip at (0,0).
 */
export function arrowPts(length = 16): Pt[] {
  const s = 4 / 3;
  return [[0, 0], [4, 4], [4, 8], [s, 16 / 3], [s, length], [-s, length], [-s, 16 / 3], [-4, 8], [-4, 4]];
}

/** Arrow centred on (cx, cy) and turned to a bearing. */
export function arrowAt(cx: number, cy: number, length: number, angle: number) {
  const pts = rotatePts(arrowPts(length).map(([x, y]) => [x, y - length / 2] as Pt), angle).map(([x, y]) => [x + cx, y + cy] as Pt);
  return { pts, box: bbox(pts) };
}
export const arrowSize = (length: number, angle: number) => arrowAt(0, 0, length, angle).box;

export const textDrawn = (d: Drawn, into: Drawn) => { into.nodes.push(...d.nodes); into.tiles.push(...d.tiles); };

/** Arrows and route symbols are the legend colour, except on military signs where they are red (Schedule 12 Parts 5 and 7). */
export const symbolInk = (doc: UkDoc, fg: string) => (doc.status === 'mod' && !doc.override.fg ? UK.red.hex : fg);

/** Junction number patch, Figure 10-2: drawn at 80% of the sign's x-height. */
export const patchWidth = (chars: number) => (chars <= 1 ? 8 : chars === 2 ? 14 : 20) * 0.8;

export function junctionPatch(ctx: Ctx, text: string, font?: string) {
  // Junction numbers are set at four fifths of the size of the legend: 4.48 sw capitals.
  const number = ownRun(font, text, 5.6 * 0.8, UK.white.hex) ?? run('transport-medium', text, 0.008, UK.white.hex);
  number.missing.forEach((c) => ctx.missing.add(c));
  const w = Math.max(patchWidth(text.length), number.w + 1.6);
  return {
    w,
    draw: (x: number, y: number): Drawn => ({
      nodes: [
        path(rrect(x, y, w, TILE, 0.8), UK.white.hex), path(rrect(x + 0.4, y + 0.4, w - 0.8, TILE - 0.8, 0.4), UK.black.hex),
        number.draw(x + (w - number.w) / 2, y + (TILE - 5.6 * 0.8) / 2 + 5.6 * 0.8),
      ],
      tiles: [{ x, y, w, h: TILE, tag: 'patch', prop: 'junction', str: text }],
    }),
  };
}

/** Route number in the Motorway alphabet, which fills the whole 8 sw tile. */
export function motorwayNumber(ctx: Ctx, text: string): Line {
  const groups = /^(\()?([ABM])(\d{1,4})(\(M\))?(\))?$/.exec(text);
  const parts = groups ? [(groups[1] ?? '') + groups[2], groups[3] + (groups[4] ?? '') + (groups[5] ?? '')] : [text];
  const runs = parts.map((t) => run('motorway', t, 0.01, UK.white.hex));
  runs.forEach((r) => r.missing.forEach((c) => ctx.missing.add(c)));
  const w = runs.reduce((a, r, i) => a + r.w + (i ? 1 : 0), 0);
  return {
    w, h: TILE, patch: false, text,
    draw: (x, top) => {
      let cx = x;
      const nodes = runs.map((r, i) => { cx += i ? 1 : 0; const n = r.draw(cx, top + TILE); cx += r.w; return n; });
      return { nodes, tiles: [{ x, y: top, w, h: TILE, prop: 'route', str: text }] };
    },
  };
}

/**
 * Shared UK drawing rules (TSRGD 2016 Schedule 12, Traffic Signs Manual Chapter 7).
 * All lengths are in stroke widths (a quarter of the x-height). Section numbers refer to Chapter 7.
 */
import { UK, UK_SCHEMES, type Scheme, type UkStatus } from './colors';
import { hasAtlas, run } from './fonts';
import { rrect, bbox, rotatePts, type Pt } from './geom';
import { path, type Node, type Box, type Issue } from './scene';
import { shaped } from './shaped';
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
  standIn: boolean;
  /** Rounds a length in sw up to the sign's Z step. */
  up: (v: number) => number;
}

export function scheme(status: UkStatus, doc: UkDoc): Scheme {
  const s = { ...UK_SCHEMES[status] };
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

export interface Piece { text: string; fill: string; patch?: UkStatus; size?: number; second?: boolean }
export interface Line {
  w: number;
  /** Height of the line: the tile, plus a patch or a tall script where present. */
  h: number;
  patch: boolean;
  text: string;
  draw: (x: number, top: number) => Drawn;
}

/** Text as tile groups in the Transport alphabet. */
function setText(ctx: Ctx, font: Scheme['font'], text: string, size: number, fill: string) {
  if (font === 'transport-medium' && !hasAtlas(font)) ctx.standIn = true;
  const segs = segments(text, wordSw(ctx.doc));
  const runs = segs.map((s) => {
    const r = run(font, s.t, size / 100, fill);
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

/** Text in the second language's own font, matched to Transport capitals (5.6 sw). */
function setShaped(ctx: Ctx, key: string, text: string, size: number, fill: string) {
  const s = shaped(key, text, 5.6 * size, fill);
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
    const t = (p.second && ctx.doc.second.font ? setShaped(ctx, ctx.doc.second.font, p.text, size, p.fill) : null)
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
        tiles.push({ x: tx, y, w: p.t.w, h });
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
export function nameRows(ctx: Ctx, s: Scheme, names: string[], alts: string[], tail?: Piece): Row[] {
  const { doc } = ctx;
  const own = doc.lang === 'other';
  const secondFirst = doc.lang === 'cy' || doc.lang === 'gd' || (own && doc.second.order === 'above');
  const style = doc.lang === 'gd' || (own && doc.second.style === 'gaelic') ? 'gaelic' : 'welsh';
  const rows: Row[] = [];
  names.forEach((name, i) => {
    const alt = doc.lang !== 'en' && alts[i] && alts[i] !== name ? alts[i] : '';
    const language = (text: string, second: boolean): Row[] => {
      const lines = text.split('|').map((v) => v.trim()).filter(Boolean)
        .map((v) => line(ctx, s.font, [{ text: v, fill: second ? secondFill(doc, s) : s.fg, second }]));
      const w = Math.max(0, ...lines.map((l) => l.w));
      return lines.map((l) => ({ line: l, gap: 0, dx: (w - l.w) / 2, w }));
    };
    const primary = language(name, false);
    const second = alt ? language(alt, true) : [];
    const pair = secondFirst ? [...second, ...primary] : [...primary, ...second];
    if (!pair.length) return;
    if (tail && i === names.length - 1) {
      const last = pair[pair.length - 1];
      const joined = line(ctx, s.font, [{ text: name, fill: s.fg }, tail]);
      pair[pair.length - 1] = { ...last, line: joined, w: joined.w, dx: 0 };
    }
    // 16.2.3: 4 sw between Welsh pairs or names; 15.5 g: 2 sw between Gaelic pairs (3 with an accented capital).
    if (i && doc.lang !== 'en') pair[0].gap = style === 'welsh' ? 4 : hasAccentedCapital(alts[i] ?? '') ? 3 : 2;
    rows.push(...pair);
  });
  return rows;
}

/**
 * Destination block for one direction: place names, route number, and a coloured panel or patch
 * where the route status differs from the sign (3.2, 3.3, 3.7).
 */
export function block(ctx: Ctx, a: Arm): Block {
  const { doc } = ctx;
  const sign = scheme(doc.status, doc);
  const own = scheme(a.status, doc);
  const differs = own.bg !== sign.bg;
  const lower = a.status === 'nonprimary' || a.status === 'local';
  const patch = differs && a.bracket && !lower;
  const panel = differs && !a.bracket;
  const s = panel ? own : sign;
  const names = split(a.names);
  const alts = doc.lang === 'en' ? [] : split(a.alt);
  const bare = normaliseRoutes(a.route.trim());
  const route = bare ? (a.bracket ? `(${bare})` : bare) : '';
  const routePiece: Piece | null = route ? { text: route, fill: patch ? own.route : s.route, patch: patch ? a.status : undefined } : null;
  const bilingual = alts.some((v, i) => v && v !== names[i]);
  const inline = !!routePiece && names.length === 1 && !bilingual && !names[0].includes('|');

  const rows = nameRows(ctx, s, names, alts, inline ? routePiece! : undefined);
  if (routePiece && !inline) {
    const before = rows[rows.length - 1]?.line.text ?? '';
    // Fig 3-16: butted; 0.5 below the line above for a bracketed number or a patch (1 under a descender).
    const gap = !rows.length ? 0 : patch ? (hasDescender(before) ? 1 : 0.5) : a.bracket ? 0.5 : 0;
    rows.push({ line: line(ctx, s.font, [routePiece]), gap });
  }

  const gaelic = doc.lang === 'gd' && alts[0] && alts[0] !== names[0] ? alts[0] : '';
  const inner = stackLines(rows, hasAccentedCapital(gaelic) && !panel ? 0.5 : 0);
  if (!panel || !rows.length) return inner;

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

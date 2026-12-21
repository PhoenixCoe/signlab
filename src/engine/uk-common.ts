/** Shared UK drawing rules (TSRGD 2016 Schedule 12, Traffic Signs Manual Chapter 7). All lengths in stroke widths. */
import { UK, UK_SCHEMES, type Scheme, type UkStatus } from './colors';
import { run } from './fonts';
import { rrect, bbox, rotatePts, type Pt } from './geom';
import { path, type Node, type Box } from './scene';
import type { Arm, UkDoc } from './model';

export const TILE = 8, BASE = 6, BORDER = 1.5, EDGE = 2.5, TOP = 2.5, BOT = 1.5;

export interface Drawn { nodes: Node[]; tiles: Box[] }
export interface Ctx { doc: UkDoc; missing: Set<string> }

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

export interface Piece { text: string; fill: string; patch?: UkStatus; size?: number }
export interface Line { w: number; draw: (x: number, top: number) => Drawn }

/** One line of tiles. Pieces are separated by the 2.5 sw word space. */
export function line(ctx: Ctx, font: Scheme['font'], pieces: Piece[]): Line {
  const gap = wordSw(ctx.doc);
  const parts = pieces.filter((p) => p.text).map((p) => {
    const size = p.size ?? 1;
    const f = p.patch ? scheme(p.patch, ctx.doc).font : font;
    const r = run(f, p.text, size / 100, p.fill, { space: gap * 100 });
    r.missing.forEach((c) => ctx.missing.add(c));
    return { ...p, r, size, pad: p.patch ? 1 : 0 };
  });
  const w = parts.reduce((a, p, i) => a + p.r.w + p.pad * 2 + (i ? gap : 0), 0);
  return {
    w,
    draw: (x, top) => {
      const nodes: Node[] = [];
      const tiles: Box[] = [];
      let cx = x;
      parts.forEach((p) => {
        const h = TILE * p.size;
        const y = top + (TILE - h);
        if (p.patch) {
          const s = scheme(p.patch, ctx.doc);
          const bw = p.r.w + 2;
          nodes.push(path(rrect(cx, y, bw, h, 1.5), s.border), path(rrect(cx + 0.5, y + 0.5, bw - 1, h - 1, 1), s.bg));
        }
        nodes.push(p.r.draw(cx + p.pad, y + BASE * p.size));
        tiles.push({ x: cx + p.pad, y, w: p.r.w, h });
        cx += p.r.w + p.pad * 2 + gap;
      });
      return { nodes, tiles };
    },
  };
}

export type Align = 'left' | 'centre' | 'right';
export interface Block { w: number; h: number; panel: boolean; draw: (x: number, y: number, align?: Align) => Drawn }

/** Stack lines with the gap given before each one. */
export function stackLines(rows: { line: Line; gap: number }[], lead = 0): Block {
  const w = Math.max(0, ...rows.map((r) => r.line.w));
  const h = rows.reduce((a, r, i) => a + TILE + (i ? r.gap : 0), lead);
  return {
    w, h, panel: false,
    draw: (x, y, align = 'left') => {
      const out: Drawn = { nodes: [], tiles: [] };
      let cy = y + lead;
      rows.forEach((r, i) => {
        if (i) cy += r.gap;
        const dx = align === 'left' ? 0 : align === 'right' ? w - r.line.w : (w - r.line.w) / 2;
        const d = r.line.draw(x + dx, cy);
        out.nodes.push(...d.nodes);
        out.tiles.push(...d.tiles);
        cy += TILE;
      });
      return out;
    },
  };
}

const split = (s: string) => s.split('\n').map((v) => v.trim()).filter(Boolean);
export const isEmptyArm = (a: Arm) => !split(a.names).length && !a.route.trim();
const ACCENTED_CAP = /^[ÀÈÌÒÙÁÉÍÓÚÂÊÎÔÛŴŶÄËÏÖÜ]/;

/**
 * Destination block for one direction: place names (with Welsh or Gaelic above English),
 * route number, and a coloured panel or patch where the route status differs from the sign.
 */
export function block(ctx: Ctx, a: Arm, extra: string[] = []): Block {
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
  const gaelic = doc.lang === 'gd';
  const altFill = gaelic ? (s.bg === UK.white.hex ? UK.green.hex : UK.yellow.hex) : s.fg;
  const rows: { line: Line; gap: number }[] = [];
  const route = a.route.trim() ? (a.bracket ? `(${a.route.trim()})` : a.route.trim()) : '';
  const routePiece: Piece | null = route
    ? { text: route, fill: patch ? own.route : s.route, patch: patch ? a.status : undefined }
    : null;
  const bilingual = alts.some((v, i) => v && v !== names[i]);
  const inline = !!routePiece && names.length === 1 && !bilingual;

  names.forEach((name, i) => {
    const alt = alts[i] && alts[i] !== name ? alts[i] : '';
    let gap = 0;
    if (i) {
      const prevBilingual = !!(alts[i - 1] && alts[i - 1] !== names[i - 1]);
      if (alt || prevBilingual) gap = gaelic ? (ACCENTED_CAP.test(alt) ? 3 : 2) : 4;
    }
    if (alt) {
      rows.push({ line: line(ctx, s.font, [{ text: alt, fill: altFill }]), gap });
      gap = 0;
    }
    const pieces: Piece[] = [{ text: name, fill: s.fg }];
    if (inline) pieces.push(routePiece!);
    rows.push({ line: line(ctx, s.font, pieces), gap });
  });
  if (routePiece && !inline) {
    rows.push({ line: line(ctx, s.font, [routePiece]), gap: a.bracket && !patch ? 0.5 : 0 });
  }
  extra.filter(Boolean).forEach((text) => rows.push({ line: line(ctx, s.font, [{ text, fill: s.fg }]), gap: 0 }));

  const firstAlt = gaelic && alts[0] && alts[0] !== names[0] ? alts[0] : '';
  const inner = stackLines(rows, ACCENTED_CAP.test(firstAlt) ? 0.5 : 0);
  if (!panel || !rows.length) return inner;
  // Panel: 0.5 sw border, 1 sw inner radius.
  const side = 1.5, top = 1.5, bottom = 0.5;
  const w = inner.w + side * 2, h = inner.h + top + bottom;
  return {
    w, h, panel: true,
    draw: (x, y, align = 'left') => {
      const d = inner.draw(x + side, y + top, align);
      return { nodes: [path(rrect(x, y, w, h, 1.5), own.border), path(rrect(x + 0.5, y + 0.5, w - 1, h - 1, 1), own.bg), ...d.nodes], tiles: d.tiles };
    },
  };
}

/**
 * The standard arrow measured from DfT artwork: 16 sw long, 8 sw head, 4 sw point, 4 sw barb, 8/3 sw shaft.
 * Returned pointing up with its tip at (0,0).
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

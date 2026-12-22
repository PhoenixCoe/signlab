/**
 * The user's own design, with no rules applied. Design units are the chosen unit (mm or inches);
 * every item is placed by its centre.
 */
import { UK } from './colors';
import { run, atlasFor, type FontId } from './fonts';
import { rrect, roundedPoly, num, type Pt } from './geom';
import { art, officialById, signSize } from './official';
import { DEFAULT_OFFICIAL, type FreeDoc, type FreeItem, type FreeShape } from './model';
import { group, part, path, type Box, type Handle, type Node, type Scene } from './scene';
import { stroked } from './parts';
import { arrowGlyph } from './glyphs';
import { entryById, hasPicture, layoutPicture } from './picture';
import { symbolNode, symbolSize, type SymbolId } from './symbols';
import { shaped, hasShapingFont } from './shaped';
import { isAlphabet, matchGrow } from './own';

interface Drawn { w: number; h: number; nodes: Node[]; missing: string[]; waiting?: boolean; lines?: Box[] }

/** Light lettering on a dark ground is set in the Medium alphabet, dark on light in the Heavy one (TSRGD 2.1.1). */
const lightInk = (hex: string) => {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex.trim());
  return !!m && (0.299 * parseInt(m[1], 16) + 0.587 * parseInt(m[2], 16) + 0.114 * parseInt(m[3], 16)) / 255 > 0.6;
};

/** Lines of text with capitals `cap` high, drawn around the origin. */
function text(item: FreeItem): Drawn {
  const cap = item.h;
  const lines = item.text.split('\n');
  const missing: string[] = [];
  let waiting = false;
  const set = lines.map((t) => {
    if (isAlphabet(item.font)) {
      const r = run(item.font, t, cap / atlasFor(item.font).cap, item.fill, item.track ? { tracking: item.track * atlasFor(item.font).cap } : {});
      missing.push(...r.missing);
      return { w: r.w, draw: r.draw };
    }
    const s = shaped(item.font, t, cap, item.fill, item.weight === 'match' ? matchGrow(item.font, lightInk(item.fill) ? 'transport-medium' : 'transport-heavy', cap) : 0);
    if (!s) { waiting = !hasShapingFont(item.font); return { w: t.length * cap * 0.6, draw: (): Node => group('', []) }; }
    missing.push(...s.missing);
    return { w: s.w, draw: s.draw };
  });
  const pitch = cap * 1.5 * (item.lead ?? 1);
  const w = Math.max(cap / 2, ...set.map((l) => l.w));
  const block = cap + (lines.length - 1) * pitch;
  // Room below the last baseline for descenders.
  const h = block + cap * 0.36;
  const boxes: Box[] = [];
  const drawn = set.map((l, i) => {
    const x = item.align === 'left' ? -w / 2 : item.align === 'right' ? w / 2 - l.w : -l.w / 2;
    boxes.push({ x, y: -h / 2 + i * pitch, w: l.w, h: cap, str: lines[i] });
    return l.draw(x, -h / 2 + cap + i * pitch);
  });
  const nodes = item.strokeW > 0 ? stroked(drawn, [1, 0, 0, 1, 0, 0], { w: item.strokeW, colour: item.stroke }, false) : drawn;
  return { w, h, nodes, missing, waiting, lines: boxes };
}

/** The outline of a shape `w` by `h` about the origin, shrunk inwards by `d` for borders. */
export function shapePath(shape: FreeShape, w: number, h: number, radius: number, d = 0): string {
  const x = w / 2 - d, y = h / 2 - d;
  if (x <= 0 || y <= 0) return '';
  if (shape === 'rect') return rrect(-x, -y, 2 * x, 2 * y, Math.max(0, radius - d));
  if (shape === 'ellipse') return `M${num(-x)} 0A${num(x)} ${num(y)} 0 0 1 ${num(x)} 0A${num(x)} ${num(y)} 0 0 1 ${num(-x)} 0Z`;
  const W = w / 2, H = h / 2;
  let pts: Pt[];
  if (shape === 'triangle') pts = [[0, -H], [W, H], [-W, H]];
  else if (shape === 'diamond') pts = [[0, -H], [W, 0], [0, H], [-W, 0]];
  else if (shape === 'octagon') {
    const a = w * (1 - Math.SQRT1_2), b = h * (1 - Math.SQRT1_2);
    pts = [[-W + a, -H], [W - a, -H], [W, -H + b], [W, H - b], [W - a, H], [-W + a, H], [-W, H - b], [-W, -H + b]];
  } else {
    const head = Math.min(w * 0.45, h * 0.6), s = h * 0.18;
    pts = [[-W, -s], [W - head, -s], [W - head, -H], [W, 0], [W - head, H], [W - head, s], [-W, s]];
  }
  // A border on a pointed shape is made by shrinking it towards the centre of the largest circle inside it.
  const r = shape === 'triangle' ? (W * h) / (W + Math.hypot(W, h)) : shape === 'diamond' ? (W * H) / Math.hypot(W, H) : Math.min(W, H);
  const cy = shape === 'triangle' ? H - r : 0;
  const k = d ? Math.max(0, 1 - d / r) : 1;
  const out = pts.map(([px, py]): Pt => [px * k, cy + (py - cy) * k]);
  return k === 0 ? '' : roundedPoly(out, out.map(() => Math.max(0, radius - d)));
}

function shape(item: FreeItem): Drawn {
  const { w, h } = item;
  const nodes: Node[] = [];
  const border = item.stroke && item.strokeW > 0 && item.shape !== 'arrow';
  if (border) nodes.push(path(shapePath(item.shape, w, h, item.radius), item.stroke));
  const inner = shapePath(item.shape, w, h, item.radius, border ? item.strokeW : 0);
  if (inner && item.fill) nodes.push(path(inner, item.fill));
  return { w, h, nodes, missing: [] };
}

/** A drawing from the library placed as one piece. */
function picture(item: FreeItem): Drawn {
  const e = entryById(item.sign);
  if (!e) return { w: item.w, h: item.w, nodes: [], missing: [] };
  const s = layoutPicture({ id: item.sign, width: item.w }, 'mm');
  const whole = (nodes: Node[]): Node[] => nodes.map((n) => (n.k === 'group' ? { ...n, id: undefined, nodes: whole(n.nodes) } : n));
  return { w: s.w, h: s.h, nodes: [group(`translate(${num(-s.w / 2)} ${num(-s.h / 2)})`, whole(s.nodes))], missing: [], waiting: !hasPicture(item.sign) };
}

function sign(item: FreeItem): Drawn {
  const s = officialById(item.sign);
  if (!s) return picture(item);
  const k = item.w / s.vw;
  const h = s.vh * k;
  const nodes = art(s, item.w);
  return { w: item.w, h, nodes: nodes ? [group(`translate(${num(-item.w / 2)} ${num(-h / 2)})`, nodes)] : [], missing: [], waiting: !nodes };
}

/** A library arrow: `h` is its length. */
function arrow(item: FreeItem): Drawn {
  const g = arrowGlyph(item.glyph ?? 'ahead', item.h);
  return { w: g.w, h: g.h, nodes: [path(g.d, item.fill, g.tf)], missing: [] };
}

/** A route symbol `h` tall. */
function symbol(item: FreeItem): Drawn {
  const id = (item.glyph ?? 'lorry') as SymbolId;
  const size = symbolSize(id);
  const k = item.h / size.h, w = size.w * k;
  return { w, h: item.h, nodes: [group(`translate(${num(-w / 2)} ${num(-item.h / 2)}) scale(${+k.toFixed(6)})`, [symbolNode(id, 0, 0, item.fill)])], missing: [] };
}

/** A piece copied from a sign, kept one unit wide so that it can be made any size. */
function copy(item: FreeItem): Drawn {
  return { w: item.w, h: item.h, nodes: item.art ? [group(`scale(${+item.w.toFixed(5)})`, item.art)] : [], missing: [] };
}

/** A picture the user added. */
function image(item: FreeItem): Drawn {
  return { w: item.w, h: item.h, nodes: item.src ? [{ k: 'image', href: item.src, x: -item.w / 2, y: -item.h / 2, w: item.w, h: item.h }] : [], missing: [] };
}

/** A board on the design: a plate with its own face, border and corners that things are placed on. */
const frame = (item: FreeItem): Drawn => shape({ ...item, shape: 'rect' });

const DRAW = { text, shape, sign, arrow, symbol, copy, image, frame };
export const drawItem = (item: FreeItem): Drawn => DRAW[item.kind](item);

/** An item placed on a drawing, as a part of it, with the boxes of its words. */
export function placeItem(item: FreeItem) {
  const d = drawItem(item);
  const node = part(item.id, [group(`translate(${num(item.x)} ${num(item.y)})${item.rot ? ` rotate(${num(item.rot)})` : ''}${item.flipX || item.flipY ? ` scale(${item.flipX ? -1 : 1} ${item.flipY ? -1 : 1})` : ''}`, d.nodes)]);
  const tiles: Box[] = (d.lines ?? []).map((l) => ({ ...l, x: item.x + l.x, y: item.y + l.y, field: item.id, prop: 'text' }));
  return { ...d, node, tiles };
}

/** The usual width of an official sign placed on a design. */
export const signWidth = (id: string) => { const s = officialById(id); return s ? signSize(s, { ...DEFAULT_OFFICIAL, id }).w : 600; };

export function layoutFree(doc: FreeDoc): Scene & { missing: string[] } {
  const { w: W, h: H } = doc;
  const b = Math.max(0, Math.min(doc.borderW, W / 2, H / 2));
  const nodes: Node[] = [];
  if (b && doc.border) nodes.push(path(rrect(0, 0, W, H, doc.radius), doc.border));
  if (doc.bg) nodes.push(path(rrect(b, b, W - 2 * b, H - 2 * b, Math.max(0, doc.radius - b)), doc.bg));
  const missing = new Set<string>();
  const tiles: Box[] = [];
  const handles: Handle[] = [];
  let waiting = false;
  for (const item of doc.items) {
    const d = placeItem(item);
    d.missing.forEach((c) => missing.add(c));
    waiting ||= !!d.waiting;
    nodes.push(d.node);
    handles.push({ id: item.id, x: item.x, y: item.y, w: d.w, h: d.h, rot: item.rot });
    tiles.push(...d.tiles);
  }
  const inch = doc.unit === 'in';
  const size = (v: number) => (inch ? `${+v.toFixed(2)} in` : `${Math.round(v)} mm`);
  return {
    w: W, h: H, unitMm: inch ? 25.4 : 1, unit: doc.unit, nodes, tiles, handles, missing: [...missing],
    issues: waiting ? [{ level: 'info', title: 'Still loading', detail: 'Part of the design appears as soon as it has loaded.' }] : [],
    specs: [
      ['Width', size(W)],
      ['Height', size(H)],
      ['Area', inch ? `${((W * H) / 144).toFixed(2)} sq ft` : `${((W * H) / 1e6).toFixed(2)} m²`],
      ['Background', doc.bg || 'None'],
      ['Border', b ? `${size(b)} ${doc.border}` : 'None'],
      ['Items', String(doc.items.length)],
    ],
  };
}

let count = 0;
export const newId = () => `i${Date.now().toString(36)}${(count++).toString(36)}`;

const base = { rot: 0, fill: UK.white.hex, stroke: '', strokeW: 0, radius: 0, text: '', font: 'transport-medium', align: 'centre' as const, shape: 'rect' as const, sign: '' };

/** A starting item sized to suit the sign it is added to. */
export function makeItem(doc: Pick<FreeDoc, 'w' | 'h' | 'unit' | 'bg'>, patch: Partial<FreeItem> & { kind: FreeItem['kind'] }): FreeItem {
  const u = Math.min(doc.w, doc.h);
  const round = (v: number) => (doc.unit === 'in' ? Math.round(v * 4) / 4 : Math.round(v));
  // Circles, diamonds and octagons start regular, and a triangle starts equilateral.
  const [sw, sh] = patch.shape === 'arrow' ? [0.5, 0.28] : patch.shape === 'triangle' ? [0.4, 0.346] : patch.kind === 'shape' && (patch.shape ?? 'rect') !== 'rect' ? [0.36, 0.36] : [0.45, 0.3];
  const size = patch.kind === 'text' ? { w: 0, h: round(u * 0.14) } : { w: round(u * sw), h: round(u * sh) };
  const fill = doc.bg === UK.white.hex || !doc.bg ? UK.black.hex : UK.white.hex;
  return { ...base, fill, id: newId(), x: round(doc.w / 2), y: round(doc.h / 2), ...size, ...patch };
}

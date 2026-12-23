/**
 * Dedicated lane signs: Traffic Signs Manual Chapter 7 section 6 and TSRGD 2016 Schedule 12 Part 5.
 * Figure 6-3 is the lane drop with its chevron marking (S12-5-6 type A), Figure 6-2 the sign before it
 * (S12-5-4) and Figure 6-4 the road that splits in two (S12-5-6 type B).
 *
 * Lengths are stroke widths. Everything is worked out for a drop on the left, inside the border, with
 * heights measured up from the bottom; a drop on the right is the mirror image with the lettering unmirrored.
 */
import { bbox, poly, rotatePts, type Pt } from './geom';
import { path, part, type Node } from './scene';
import {
  TILE, EDGE, TOP, BOT, scheme, borderSw, line, block, nameRows, stackLines, arrowPts, motorwayNumber, junctionPatch,
  symbolInk, textDrawn, type Ctx, type Drawn,
} from './uk-common';
import { normaliseRoutes } from './uk-text';
import type { LaneGroup } from './model';
import type { Layout } from './uk';

/** 6.1.3: these signs take an 18 sw arrow, head 8 wide, with the tops of all arrows level. */
export const ARROW = 18;
/** 6.1.9: the distances to the junction these signs may give. Any other needs authorisation. */
export const LANE_DISTANCES = ['2', '1¾', '1⅔', '1½', '1⅓', '1¼', '1', '¾', '⅔', '½', '⅓'];
/** Figure 6-1: lane lines 1 wide, in marks of 8 with 4 between. */
const LINE = 1, MARK = 8, SPACE = 4, MODULE = MARK + SPACE;
/** 6.1.6: a shorter piece of lane line is left out. */
const SHORTEST = 3;
/** Figures 6-3 and 6-4: inclined arrows are 67.5 degrees to the road. */
const LEAN = 22.5;
/** The two arms of a chevron marking are 22.5 degrees apart, and 32 sw long. */
const HALF = Math.PI / 16, ARM = 32;
/** The inside point of the V, above its foot. */
const POINT = 2.613;

/** Where a marking's arms end, its foot covering the lane line from x = 0 to 1. Heights are upwards. */
export function markingOutline(kind: 'drop' | 'split'): Pt[] {
  if (kind === 'drop') {
    // Type A: one arm carries on upright as the lane line, the other leans out at 67.5 degrees.
    const out: Pt = [-ARM * Math.sin(2 * HALF), ARM * Math.cos(2 * HALF)];
    return [[0, 0], out, [out[0] + Math.cos(2 * HALF), out[1] + Math.sin(2 * HALF)], [0, POINT], [0, ARM], [1, ARM], [1, 0]];
  }
  // Type B: the same V, stood upright.
  const x = ARM * Math.sin(HALF), y = ARM * Math.cos(HALF), dx = Math.cos(HALF), dy = Math.sin(HALF);
  return [[0, 0], [-x, y], [-x + dx, y + dy], [0.5, POINT], [1 + x - dx, y + dy], [1 + x, y], [1, 0]];
}

/**
 * The three chevrons, pointing at the foot of the V: 2 sw thick, 3 apart, 0.75 inside the arms (Figure 6-3).
 * Their arms are square to each other. The Regulations allow no other number or shape (6.1.7).
 */
export function chevrons(kind: 'drop' | 'split'): Pt[][] {
  const tilt = kind === 'drop' ? HALF : 0, t = Math.tan(HALF), inset = 0.75 / Math.sin(HALF);
  const foot = kind === 'drop' ? 0 : 0.5;
  // From measurements along the axis of the V and across it.
  const at = (along: number, across: number): Pt => [
    foot - along * Math.sin(tilt) + across * Math.cos(tilt), POINT + along * Math.cos(tilt) + across * Math.sin(tilt),
  ];
  const corner = (d: number): [number, number] => { const across = ((d - inset) * t) / (1 - t); return [d + across, across]; };
  return [0, 1, 2].map((i) => {
    const upper = 23.02 - i * 5 * Math.SQRT2, lower = upper - 2 * Math.SQRT2;
    const [a1, b1] = corner(upper), [a2, b2] = corner(lower);
    return [at(a1, -b1), at(upper, 0), at(a1, b1), at(a2, b2), at(lower, 0), at(a2, -b2)];
  });
}

/** Marks of a lane line between two heights. They are set so that one ends 1 sw above the arrow tips (6.1.5). */
export function laneMarks(anchor: number, ceiling: number): [number, number][] {
  const out: [number, number][] = [];
  for (let k = -20; k <= 20; k++) {
    const low = Math.max(BOT, anchor - MARK + k * MODULE), high = Math.min(ceiling, anchor + k * MODULE);
    if (high - low >= SHORTEST - 1e-6) out.push([low, high]);
  }
  return out;
}

interface Column { w: number; h: number; panel: boolean; draw: (x: number, y: number) => Drawn }
const lines = (v: string) => v.split('\n').map((t) => t.trim()).filter(Boolean);

/** The destinations and road number over one group of lanes, ranged left (6.1.8). */
function column(ctx: Ctx, g: LaneGroup): Column {
  const { doc } = ctx;
  const sign = scheme(doc.status, doc);
  // A destination by another class of road has its panel or patch, as on any direction sign.
  if (scheme(g.status, doc).bg !== sign.bg) {
    const b = block(ctx, g);
    return { w: b.w, h: b.h, panel: b.bottomEdge === 'panel', draw: (x, y) => b.draw(x, y, 'left') };
  }
  const motorway = doc.status === 'motorway';
  const text = normaliseRoutes(g.route.trim());
  const route = text && g.bracket ? `(${text})` : text;
  const number = !route ? null : motorway && !g.font ? motorwayNumber(ctx, route)
    : line(ctx, sign.font, [{ text: route, fill: sign.route, font: g.font }]);
  const rows = nameRows(ctx, sign, lines(g.names), doc.lang === 'en' ? [] : lines(g.alt), undefined, g.font);
  const last = rows[rows.length - 1];
  const namesW = stackLines(rows).w;

  if (number && last && g.place === 'beside') {
    const names = stackLines(rows);
    const w = Math.max(namesW, (last.dx ?? 0) + last.line.w + 2.5 + number.w);
    return {
      w, h: names.h, panel: false,
      draw: (x, y) => {
        const a = names.draw(x, y), n = number.draw(x + w - number.w, y + names.h - last.line.h);
        return { nodes: [...a.nodes, ...n.nodes], tiles: [...a.tiles, ...n.tiles] };
      },
    };
  }
  if (number) {
    const gap = !rows.length ? 0 : motorway ? 2 : g.bracket ? 0.5 : 0;
    rows.push({ line: number, gap, dx: g.place === 'right' ? Math.max(0, namesW - number.w) : 0 });
  }
  const all = stackLines(rows);
  return { w: all.w, h: all.h, panel: all.bottomEdge === 'panel', draw: (x, y) => all.draw(x, y) };
}

const clamp = (v: number, high: number) => Math.min(high, Math.max(1, Math.round(v) || 1));
const leanPts = (angle: number) => rotatePts(arrowPts(ARROW), angle);

export function lanes(ctx: Ctx): Layout {
  const { doc } = ctx;
  const L = doc.lanes;
  const s = scheme(doc.status, doc), b = borderSw(doc), ink = symbolInk(doc, s.fg);
  const split = L.layout === 'split', drop = L.layout === 'wedge';
  const mirrored = !split && L.side === 'right';
  const nE = clamp(L.exit.lanes, 2), nA = clamp(L.ahead.lanes, 4);
  const exit = column(ctx, L.exit), ahead = column(ctx, L.ahead);
  const miles = L.layout === 'plain' ? L.distance.trim() : '';
  const dist = miles ? line(ctx, s.font, [{ text: `${miles} m`, fill: s.fg, font: doc.fonts?.['lanes.distance'], prop: 'distance' }]) : null;
  const patch = L.junction.trim() ? junctionPatch(ctx, L.junction.trim(), doc.fonts?.['lanes.junction']) : null;

  // Figure 6-2: a distance has its own row under the arrows, which lift to 1.5 above it.
  const arrowFoot = dist ? BOT + TILE + 1.5 : EDGE;
  const arrowTop = arrowFoot + ARROW;
  /** 6.1.3: a bar where two or more lanes lead to one place; 1.5 above tiles and 2.5 above panels. */
  const need = (col: Column, n: number) => {
    const floor = arrowTop + (n > 1 ? EDGE + LINE : 0) + (col.panel ? EDGE : BOT);
    return { floor, height: TOP + col.h + floor };
  };
  const E = need(exit, nE), A = need(ahead, nA);
  const legends = Math.max(E.height, A.height);

  // The chevron marking: its foot is where a lane line mark would start, or one module higher (6.1.7).
  const marked = drop || split;
  const rise = split ? ARM * Math.cos(HALF) + Math.sin(HALF) : ARM;
  const low = arrowTop + 1 - MARK;
  const raised = L.chevrons === 'raised' || (L.chevrons === 'auto' && legends >= low + MODULE + rise + TOP - TILE);
  const foot = raised ? low + MODULE : low;
  const inner = Math.max(legends, marked ? foot + rise + TOP : 0);

  /** How far the leaning arm reaches past its foot at a given height. */
  const lean = split ? HALF : 2 * HALF;
  const reach = (h: number) => (marked ? Math.max(0, Math.min(h - foot, ARM * Math.cos(lean))) * Math.tan(lean) : 0);

  // The longer legend hangs from the top; the other sits on its bar or arrow. Without chevrons the two are level (6.1.3).
  // A sign widened to the road has width to spare, so the shorter legend hangs from the top too rather than sitting on its bar (6.1.4: the gap may be increased for balance).
  const level = L.layout === 'plain' || !!L.laneWidth;
  const hung = (mine: number, other: number) => level || mine >= other;
  const topOf = (col: Column, me: typeof E, other: typeof E, height: number) => (hung(me.height, other.height) ? height - TOP : me.floor + col.h);
  /** How much room a legend wants between its outer border and the lane line, clear of the chevron marking. */
  const room = (col: Column, top: number, farSide: boolean) => {
    const tiles = col.draw(0, 0).tiles;
    return Math.max(col.w + 2 * EDGE, ...tiles.map((t) => EDGE + (farSide ? col.w - t.x : t.x + t.w) + EDGE + reach(top - t.y)));
  };

  const slant = marked;
  const straightW = 8, slantW = bbox(leanPts(LEAN)).w;
  const exitW = slant ? slantW : straightW, aheadW = split ? slantW : straightW;
  // A leaning arrow is centred in its lane, and the lane nearest the chevrons must also keep it 1.5 clear of them.
  const clear = (angle: number) => {
    const pts = leanPts(angle), bounds = bbox(pts);
    // The same clearance on either branch of a split, which is symmetrical.
    return 2 * Math.max(...pts.map(([px, py]) => px - bounds.x - bounds.w / 2 + reach(arrowTop - (py - bounds.y)) + 1.5));
  };
  const least = (n: number, arrow: number, nearMarking = 0) => n * Math.max(arrow + 2 * EDGE, nearMarking) + (n - 1) * LINE;
  const clearance = marked ? clear(-LEAN) : 0;
  // The corner of the exit side: junction number, then distance. Figure 6-2 keeps them in the first lane, clear of the lane line, and 6.1.4 keeps lanes to one destination the same width, so every exit lane is made wide enough.
  const corner = (patch?.w ?? 0) + (patch && dist ? 4 : 0) + (dist?.w ?? 0);
  // A junction number with no distance sits beside the first arrow, so the lane must be wide enough for both.
  const beside = patch && !dist ? nE * 2 * (EDGE + patch.w + 1.5 + exitW / 2) + (nE - 1) * LINE : 0;

  const exitTop = topOf(exit, E, A, inner), aheadTop = topOf(ahead, A, E, inner);
  let x0 = Math.max(split ? room(exit, exitTop, false) : marked ? room(exit, exitTop, mirrored) : exit.w + 2 * EDGE,
    least(nE, exitW, clearance), corner ? nE * (corner + 2 * EDGE) + (nE - 1) * LINE : 0, beside);
  let rest = Math.max(split ? room(ahead, aheadTop, true) : ahead.w + 2 * EDGE, least(nA, aheadW, split ? clearance : 0));

  // 9.1.4: a gantry sign sits over the lanes of the road, so no lane on it is narrower than a lane of the road.
  const roadLane = L.laneWidth ? L.laneWidth / (doc.xh / 4) : 0;
  if (roadLane) { x0 = Math.max(x0, nE * roadLane + (nE - 1) * LINE); rest = Math.max(rest, nA * roadLane + (nA - 1) * LINE); }

  // 6.1.4: the widest lane is at most twice the narrowest. A split is kept even.
  const each = (width: number, n: number) => (width - (n - 1) * LINE) / n;
  if (split && nE === nA) x0 = rest = Math.max(x0, rest);
  if (each(x0, nE) > 2 * each(rest, nA)) rest = (nA * each(x0, nE)) / 2 + (nA - 1) * LINE;
  else if (each(rest, nA) > 2 * each(x0, nE)) x0 = (nE * each(rest, nA)) / 2 + (nE - 1) * LINE;

  return {
    w: x0 + LINE + rest + 2 * b,
    h: inner + 2 * b,
    draw: (W, H) => {
      // Sizes are rounded up, and the spare goes into the lanes and above the legends.
      const Wi = W - 2 * b, Hi = H - 2 * b;
      const spare = Wi - (x0 + LINE + rest);
      const left = split ? x0 + spare / 2 : x0, right = Wi - left - LINE;
      const X = (x: number) => (mirrored ? W - b - x : b + x);
      const Y = (h: number) => H - b - h;
      const out: Drawn = { nodes: [], tiles: [] };
      const shape = (pts: Pt[]): Node => path(poly(pts.map(([x, h]): Pt => [X(x), Y(h)])), ink);
      const box = (x1: number, x2: number, h1: number, h2: number): Node => shape([[x1, h1], [x2, h1], [x2, h2], [x1, h2]]);
      const anchor = arrowTop + 1;

      // Between the two destinations: the chevron marking, or a lane line the height of the sign.
      if (marked) {
        out.nodes.push(part('marking', [
          shape(markingOutline(split ? 'split' : 'drop').map(([x, h]): Pt => [left + x, foot + h])),
          ...chevrons(split ? 'split' : 'drop').map((c) => shape(c.map(([x, h]): Pt => [left + x, foot + h]))),
        ]));
        out.nodes.push(part('lines', laneMarks(anchor, foot - SPACE).map(([h1, h2]) => box(left, left + LINE, h1, h2))));
      } else out.nodes.push(part('lines', laneMarks(anchor, Hi - BOT).map(([h1, h2]) => box(left, left + LINE, h1, h2))));

      /** The lanes of one group: lines between them, their arrows and the bar over them. */
      const group = (side: 'exit' | 'ahead', from: number, width: number, n: number, angle: number, barFrom: number, barTo: number) => {
        const lane = each(width, n);
        for (let i = 0; i < n; i++) {
          const x = from + i * (lane + LINE);
          if (i) out.nodes.push(part('lines', laneMarks(anchor, anchor).map(([h1, h2]) => box(x - LINE, x, h1, h2))));
          const pts = leanPts(angle), bounds = bbox(pts);
          // 6.1.4: each arrow is centred in its lane.
          out.nodes.push(part(`arrow.lanes.${side}.${i}`, [shape(pts.map(([px, py]): Pt => [x + lane / 2 + px - bounds.x - bounds.w / 2, arrowTop - (py - bounds.y)]))]));
        }
        if (n > 1) out.nodes.push(part(`bar.${side}`, [box(barFrom, barTo, arrowTop + EDGE, arrowTop + EDGE + LINE)]));
      };
      const barTop = arrowTop + EDGE + LINE;
      group('exit', 0, left, nE, slant ? -LEAN : 0, EDGE, left - reach(barTop) - EDGE);
      group('ahead', left + LINE, right, nA, split ? LEAN : 0, left + LINE + (split ? reach(barTop) : 0) + EDGE, Wi - EDGE);

      // Lettering is placed, not mirrored.
      const at = (x: number, width: number) => (mirrored ? W - b - x - width : b + x);
      const put = (field: string, d: Drawn) => textDrawn({ nodes: [part(field, d.nodes)], tiles: d.tiles.map((t) => ({ ...t, field })) }, out);
      // 6.1.4 and 9.1.4: where the lanes are wider than the legend needs, the legend is centred over them.
      // A sign widened to the road (laneWidth) does this on both branches, but never closer to the chevron marking than the natural sign keeps it.
      const exitTopH = topOf(exit, E, A, Hi), aheadTopH = topOf(ahead, A, E, Hi);
      const exitFar = split ? false : mirrored;
      const exitTiles = exit.draw(0, 0).tiles, aheadTiles = ahead.draw(0, 0).tiles;
      const exitMost = Math.min(...exitTiles.map((t) => left - EDGE - reach(exitTopH - t.y) - (exitFar ? exit.w - t.x : t.x + t.w)), left - EDGE - exit.w);
      const exitX = L.laneWidth ? Math.max(EDGE, Math.min(left / 2 - exit.w / 2, exitMost)) : EDGE;
      put('lanes.exit', exit.draw(at(exitX, exit.w), Y(exitTopH)));
      // The other legend starts at the lane line, centred where its lanes are wider than it needs (6.1.4).
      const aheadLeast = left + LINE + EDGE + Math.max(0, ...aheadTiles.map((t) => reach(aheadTopH - t.y) - t.x));
      const aheadX = split
        ? (L.laneWidth ? Math.min(Wi - EDGE - ahead.w, Math.max(aheadLeast, left + LINE + (right - ahead.w) / 2)) : Wi - EDGE - ahead.w)
        : left + LINE + Math.max(EDGE, (right - ahead.w) / 2);
      put('lanes.ahead', ahead.draw(at(aheadX, ahead.w), Y(aheadTopH)));

      const row = Y((dist ? BOT : EDGE) + TILE);
      if (patch) put('lanes.junction', patch.draw(at(EDGE, patch.w), row));
      if (dist) put('lanes.distance', dist.draw(at(EDGE + (patch ? patch.w + 4 : 0), dist.w), row));
      return out;
    },
  };
}

/** Figure 9-3: the downward arrow of a lane drop gantry sign, 17 wide and 7 high, shaft 4 wide and 3 deep, tips 1 below the top. */
export const DOWN_W = 17, DOWN_H = 7;
// TSRGD Schedule 12 Part 5 item 8 (drawing measured from the Act's own image): 17 wide, 7 high, shaft 4 wide,
// wing tips 1 below the top, wings meet the shaft 2.5 below the top.
const DOWN: Pt[] = [[-2, 0], [2, 0], [2, 2.5], [DOWN_W / 2, 1], [0, DOWN_H], [-DOWN_W / 2, 1], [-2, 2.5]];
/** Figure 9-1: 4.5 above the legend against the sky (2.5 with a name panel or grey backing board), bar 1.5 under tiles or 2.5 under a panel, 2.5 above the arrow and below it. */
const SKY = 4.5;
/** Figure 9-5 shows a small space between neighbouring faces on one gantry; the manual gives no size, so each face is made this much narrower than its lanes. */
export const FACE_GAP = 8;

/**
 * 9.1.4 and Figures 9-1 and 9-4: one face of a lane drop gantry sign, over the lanes it serves. The legend is centred
 * on the face, a bar runs 2.5 from each side, and a downward arrow is centred over every lane (the face may be widened
 * to cover them, and then the spacing does not change, only the side gaps). A road with two ways on goes on two faces.
 */
export function overhead(ctx: Ctx): Layout {
  const { doc } = ctx;
  const L = doc.lanes;
  const s = scheme(doc.status, doc), b = borderSw(doc), ink = symbolInk(doc, s.fg);
  const n = clamp(L.ahead.lanes, 4);
  const col = column(ctx, L.ahead);
  const legendToBar = col.panel ? EDGE : BOT;
  const bodyH = col.h + legendToBar + LINE + EDGE + DOWN_H + EDGE;
  const road = L.laneWidth ? L.laneWidth / (doc.xh / 4) : 0;
  // Each lane needs room for its arrow; the legend needs the same either side. A road lane sets the width when it is given.
  const natural = Math.max(col.w + 2 * EDGE, n * (DOWN_W + 2 * EDGE));
  const inner = Math.max(natural, road ? n * road - FACE_GAP : 0);
  return {
    w: inner + 2 * b,
    h: SKY + bodyH + 2 * b,
    draw: (W, H) => {
      // Sizes are rounded up: the spare width is shared by the lanes, and the spare height goes above the legend.
      const Wi = W - 2 * b, Hi = H - 2 * b;
      const out: Drawn = { nodes: [], tiles: [] };
      // 9.1.4: each arrow is centred over its road lane, so they keep the road's spacing however the face is rounded.
      const lane = road || Wi / n;
      const foot = b + Hi - EDGE, arrowTop = foot - DOWN_H, barBottom = arrowTop - EDGE, barTop = barBottom - LINE;
      const legendTop = barTop - legendToBar - col.h;
      out.nodes.push(part('bar.ahead', [path(poly([[b + EDGE, barTop], [b + Wi - EDGE, barTop], [b + Wi - EDGE, barBottom], [b + EDGE, barBottom]]), ink)]));
      for (let i = 0; i < n; i++) {
        const cx = b + Wi / 2 + (i - (n - 1) / 2) * lane;
        out.nodes.push(part(`arrow.lanes.ahead.${i}`, [path(poly(DOWN.map(([x, y]): Pt => [cx + x, arrowTop + y])), ink)]));
      }
      const d = col.draw(b + (Wi - col.w) / 2, legendTop);
      textDrawn({ nodes: [part('lanes.ahead', d.nodes)], tiles: d.tiles.map((t) => ({ ...t, field: 'lanes.ahead' })) }, out);
      return out;
    },
  };
}

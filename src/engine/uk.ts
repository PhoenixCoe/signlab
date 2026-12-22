/**
 * UK sign layouts (Traffic Signs Manual Chapter 7). Lengths are stroke widths (sw = x-height / 4)
 * until the frame converts to millimetres. Section and figure numbers refer to Chapter 7.
 */
import { UK, UK_SCHEMES } from './colors';
import { rrect, rrect4, roundedPoly, offsetPoly, poly, polar, num, type Pt } from './geom';
import { path, move, group, part, type Node, type Scene, type Box, type Issue } from './scene';
import { lanes, overhead } from './uk-lanes';
import {
  TILE, EDGE, TOP, BOT, scheme, borderSw, line, block, stackLines, nameRows, secondFill, isEmptyArm, arrowAt, arrowSize,
  textDrawn, motorwayNumber, junctionPatch, patchWidth, symbolInk, type Ctx, type Drawn, type Block, type Line, type Row, type Facing,
  englishSize, secondSize,
} from './uk-common';
import { isRoute, normaliseRoutes } from './uk-text';
import { roadOf, type Arm, type UkDoc } from './model';

export { patchWidth };

export interface Layout {
  w: number;
  h: number;
  /** Draws the face; W and H are the rounded size, (ox, oy) shift the content to the centre of it. */
  draw: (W: number, H: number, ox: number, oy: number) => Drawn;
  /** Plate outline if it is not a plain rounded rectangle. */
  plate?: (W: number, H: number) => Node[];
}

const none = (): Drawn => ({ nodes: [], tiles: [] });
/** Adds a drawing as a named part of the sign, so that it can be picked up and its words changed. */
const from = (field: string, d: Drawn, into: Drawn) => textDrawn({ nodes: [part(field, d.nodes)], tiles: d.tiles.map((t) => ({ ...t, field })) }, into);

const rectPlate = (doc: UkDoc) => (W: number, H: number): Node[] => {
  const s = scheme(doc.status, doc), b = borderSw(doc);
  return [path(rrect(0, 0, W, H, b * 2), s.border), path(rrect(b, b, W - 2 * b, H - 2 * b, b), s.bg)];
};

/* ───────────── stack-type advance direction sign (section 4) ───────────── */
function stack(ctx: Ctx): Layout {
  const { doc } = ctx;
  const s = scheme(doc.status, doc), b = borderSw(doc);
  const usable = doc.rows.filter((r) => !isEmptyArm(r));
  if (usable.length > 3) ctx.issues.push({ level: 'fail', title: 'More than three directions on a stack sign', detail: 'Use a map-type sign for four or more.', ref: 'TSM Ch7 4.1.1' });
  // 4.3.3: ahead, then left turns anticlockwise, then right turns clockwise.
  const order = (angle: number) => (angle === 0 ? 0 : angle < 0 ? 1000 - angle : 2000 + angle);
  const rows = [...usable].sort((a, z) => order(a.angle) - order(z.angle)).map((r) => {
    const bl = block(ctx, r, r.angle < 0 ? -1 : r.angle > 0 ? 1 : 0);
    const length = r.angle === 0 && bl.lines === 1 && bl.h <= 14 ? 14 : 16;
    const size = arrowSize(length, r.angle);
    const byLegend = bl.h + TOP + (bl.bottomEdge === 'panel' ? EDGE : BOT);
    const byArrow = size.h + 2 * EDGE;
    const core = Math.max(byLegend, byArrow);
    // 4.2.1: where the arrow sets the height, the gap above tiles is 1 sw more than below.
    const tiled = bl.topEdge === 'tile' && bl.bottomEdge === 'tile';
    const top = byArrow > byLegend ? (core - bl.h + (tiled ? 1 : 0)) / 2 : TOP;
    return { r, bl, length, size, core, top, right: r.angle > 0, field: `rows.${doc.rows.indexOf(r)}` };
  });
  const titles = doc.junctionName.split('\n').map((v) => v.trim()).filter(Boolean)
    .map((v) => line(ctx, s.font, [{ text: v.toLocaleUpperCase('en-GB'), fill: s.fg, font: doc.fonts?.junctionName, prop: 'junctionName' }]));
  const titleW = Math.max(0, ...titles.map((t) => t.w));
  // Fig 4-9: the junction name sits 2.8 below the border and 1.2 above its 1.5 divider.
  const titleH = titles.length ? 2.8 + titles.length * TILE + 1.2 : 0;
  const rowW = (r: (typeof rows)[number]) => EDGE + r.size.w + EDGE + r.bl.w + EDGE;
  const w = 2 * b + Math.max(16, ...rows.map(rowW), titles.length ? titleW + 2 * EDGE : 0);
  const h = 2 * b + (titles.length ? titleH + 1.5 : 0) + rows.reduce((a, r, i) => a + r.core + (i ? 1 : 0), 0);

  const cells = (H: number) => {
    const extra = rows.length ? (H - h) / rows.length : 0;
    const list: { y: number; h: number; row?: (typeof rows)[number] }[] = [];
    let y = b;
    if (titles.length) { list.push({ y, h: titleH }); y += titleH + 1.5; }
    rows.forEach((row) => { list.push({ y, h: row.core + extra, row }); y += row.core + extra + 1; });
    return list;
  };
  return {
    w, h,
    plate: (W, H) => {
      const list = cells(H);
      // 4.3.2: corner radii beside a divider equal its width.
      const radius = (i: number) => (i < 0 || i >= list.length - 1 ? b : titles.length && i === 0 ? 1.5 : 1);
      return [
        path(rrect(0, 0, W, H, b * 2), s.border),
        ...list.map((c, i) => {
          const top = i === 0 ? b : radius(i - 1), bottom = radius(i);
          return path(rrect4(b, c.y, W - 2 * b, c.h, [top, top, bottom, bottom]), s.bg);
        }),
      ];
    },
    draw: (W, H) => {
      const out = none();
      cells(H).forEach((c) => {
        const row = c.row;
        if (!row) {
          titles.forEach((t, i) => from('junctionName', t.draw((W - t.w) / 2, c.y + 2.8 + i * TILE), out));
          return;
        }
        const extra = c.h - row.core;
        const ax = row.right ? W - b - EDGE - row.size.w : b + EDGE;
        const lx = row.right ? ax - EDGE - row.bl.w : ax + row.size.w + EDGE;
        from(row.field, row.bl.draw(lx, c.y + row.top + extra / 2), out);
        const a = arrowAt(ax + row.size.w / 2, c.y + c.h / 2, row.length, row.r.angle);
        out.nodes.push(part(`arrow.${row.field}`, [path(poly(a.pts), symbolInk(doc, s.fg))]));
      });
      return out;
    },
  };
}

/* ───────────── map-type: side legends ───────────── */
interface SideArm { bl: Block; w: number; len: number; x: number }
/** Figure 5-2: the arm's point reaches two thirds of the way along its longest legend line. */
function sideArm(ctx: Ctx, a: Arm, inner: number, clear: number, facing: Facing): SideArm {
  const bl = block(ctx, a, facing);
  const w = UK_SCHEMES[a.status].arm;
  const x0 = inner + clear;
  const len = Math.max(inner + 12 + w / 2, x0 + (2 / 3) * bl.w); // 5.4.4: at least 12 sw of arm
  return { bl, w, len, x: len - (2 / 3) * bl.w };
}

/** Collects extents so the sign can be sized around arms and legends. */
function extents() {
  const b = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  return {
    add: (x: number, y: number, w = 0, h = 0) => {
      b.x0 = Math.min(b.x0, x); b.y0 = Math.min(b.y0, y); b.x1 = Math.max(b.x1, x + w); b.y1 = Math.max(b.y1, y + h);
    },
    box: b,
  };
}

/* ───────────── map-type advance direction sign, priority junction (section 5) ───────────── */
function junction(ctx: Ctx): Layout {
  const { doc } = ctx;
  const s = scheme(doc.status, doc), b = borderSw(doc);
  const sh = UK_SCHEMES[doc.approach].arm / 2;
  const { ahead, left, right } = doc.junction;
  const above = doc.sideLegend === 'above';
  const L = isEmptyArm(left) ? null : sideArm(ctx, left, sh, 4, -1);
  const R = isEmptyArm(right) ? null : sideArm(ctx, right, sh, 4, 1);
  const F = isEmptyArm(ahead) ? null : { bl: block(ctx, ahead), h: UK_SCHEMES[ahead.status].arm / 2 };
  const hl = L ? L.w / 2 : 0, hr = R ? R.w / 2 : 0, hs = Math.max(hl, hr);
  const legendY = (m: SideArm) => (above ? -m.w / 2 - (m.bl.bottomEdge === 'panel' ? 2.5 : 1.5) - m.bl.h : m.w / 2 + 2.5);
  // Forward block over the stem; to one side only, it ranges to the border beside the stem (5.3.5).
  const fx = !F ? 0 : R && !L ? -sh - 1.5 : L && !R ? sh + 1.5 - F.bl.w : -F.bl.w / 2;
  const tipGap = F && (F.bl.bottomEdge === 'panel' || F.bl.descender) ? 1.5 : 0;
  let tip = -(hs + 12.5);
  // 5.6: at least 12 sw between unrelated blocks one above another, 14 if the upper is a panel or patch.
  if (above && F) {
    for (const [m, x] of [[L, L ? -L.x - L.bl.w : 0], [R, R ? R.x : 0]] as const) {
      if (m && x < fx + F.bl.w + 2.5 && x + m.bl.w > fx - 2.5) tip = Math.min(tip, legendY(m) - (F.bl.bottomEdge === 'panel' ? 14 : 12) + tipGap);
    }
  }
  if (!F) tip = -hs;
  let bottom = hs + 12.5;
  if (!above) for (const m of [L, R]) if (m) bottom = Math.max(bottom, legendY(m) + m.bl.h);

  // One outline for the stem and arms, with 1 sw fillets where they meet and 90 degree points.
  const pts: Pt[] = [], rad: number[] = [];
  const add = (x: number, y: number, r = 0) => { pts.push([x, y]); rad.push(r); };
  const fh = F ? F.h : 0;
  add(-sh, bottom);
  if (L) {
    add(-sh, hl, 1); add(-L.len + hl, hl); add(-L.len, 0); add(-L.len + hl, -hl);
    if (F) add(-fh, -hl, 1); else if (!R) add(sh, -hl);
  } else {
    add(-sh, F ? 0 : -hr); if (F && fh !== sh) add(-fh, 0);
  }
  if (F) { add(-fh, tip + fh); add(0, tip); add(fh, tip + fh); }
  if (R) {
    if (F) add(fh, -hr, 1);
    add(R.len - hr, -hr); add(R.len, 0); add(R.len - hr, hr); add(sh, hr, 1);
  } else if (F) {
    add(fh, fh !== sh ? 0 : -hl); if (fh !== sh) add(sh, 0);
  }
  add(sh, bottom);

  const e = extents();
  pts.forEach(([x, y]) => e.add(x, y));
  if (L) e.add(-L.x - L.bl.w, legendY(L), L.bl.w, L.bl.h);
  if (R) e.add(R.x, legendY(R), R.bl.w, R.bl.h);
  if (F) e.add(fx, tip - tipGap - F.bl.h, F.bl.w, F.bl.h);
  // The stem stands 4 sw inside the border when arms go one way only; arm tops are 4 sw down with nothing ahead.
  if (R && !L) e.add(-sh - 1.5, 0);
  if (L && !R) e.add(sh + 1.5, 0);
  if (!F) e.add(0, -hs - 1.5);
  const { x0, x1, y0 } = e.box;
  const w = x1 - x0 + 2 * (b + EDGE);
  const h = e.box.y1 - y0 + 2 * b + TOP + BOT;
  return {
    w, h,
    draw: (_W, H, ox) => {
      const out = none();
      const gx = ox + b + EDGE - x0;
      const gy = (H - h) / 2 + b + TOP - y0;
      const stemEnd = H - b - BOT - gy; // 5.7.2: stem base 1.5 above the border
      const full = pts.map(([x, y]) => [x, y === bottom ? Math.max(bottom, stemEnd) : y] as Pt);
      out.nodes.push(part('map', [path(roundedPoly(full, rad), symbolInk(doc, s.fg))]));
      if (L) from('junction.left', L.bl.draw(-L.x - L.bl.w, legendY(L), 'left'), out);
      if (R) from('junction.right', R.bl.draw(R.x, legendY(R), 'left'), out);
      if (F) from('junction.ahead', F.bl.draw(fx, tip - tipGap - F.bl.h, 'left'), out);
      return { nodes: [move(gx, gy, out.nodes)], tiles: out.tiles.map((t) => ({ ...t, x: t.x + gx, y: t.y + gy })) };
    },
  };
}

/* ───────────── map-type advance direction sign, roundabout (5.10) ───────────── */
export const RING_IN = 7, RING_OUT = 12;

function armShape(bearing: number, w: number, len: number): string {
  const u = polar(0, 0, 1, bearing), p = polar(0, 0, 1, bearing + 90);
  const at = (a: number, c: number): Pt => [u[0] * a + p[0] * c, u[1] * a + p[1] * c];
  const h = w / 2;
  return poly([at(RING_OUT - 2, -h), at(len - h, -h), at(len, 0), at(len - h, h), at(RING_OUT - 2, h)]);
}

/** 1 sw fillet between an arm side and the outside of the ring. */
function fillets(bearing: number, w: number): string {
  const u = polar(0, 0, 1, bearing), p = polar(0, 0, 1, bearing + 90);
  const at = (a: number, c: number): Pt => [u[0] * a + p[0] * c, u[1] * a + p[1] * c];
  const f = 1, h = w / 2;
  const along = Math.sqrt((RING_OUT + f) ** 2 - (h + f) ** 2);
  return [-1, 1].map((side) => {
    const c = at(along, side * (h + f));
    const onRing: Pt = [(c[0] * RING_OUT) / (RING_OUT + f), (c[1] * RING_OUT) / (RING_OUT + f)];
    const onArm = at(along, side * h);
    const inside = at(RING_OUT - 2, side * h);
    const sweep = (onArm[0] - c[0]) * (onRing[1] - c[1]) - (onArm[1] - c[1]) * (onRing[0] - c[0]) > 0 ? 1 : 0;
    return `M${num(inside[0])} ${num(inside[1])}L${num(onArm[0])} ${num(onArm[1])}A${f} ${f} 0 0 ${sweep} ${num(onRing[0])} ${num(onRing[1])}Z`;
  }).join('');
}

export function ringPath(breakAt: number | null): string {
  if (breakAt === null) {
    const circle = (r: number, sweep: number) => `M0 ${-r}A${r} ${r} 0 1 ${sweep} 0 ${r}A${r} ${r} 0 1 ${sweep} 0 ${-r}Z`;
    return circle(RING_OUT, 1) + circle(RING_IN, 0);
  }
  const a1 = breakAt + 15, a2 = breakAt - 15;
  const p = (r: number, a: number) => polar(0, 0, r, a).map(num).join(' ');
  return `M${p(RING_OUT, a1)}A${RING_OUT} ${RING_OUT} 0 1 1 ${p(RING_OUT, a2)}L${p(RING_IN, a2)}A${RING_IN} ${RING_IN} 0 1 0 ${p(RING_IN, a1)}Z`;
}

function roundabout(ctx: Ctx): Layout {
  const { doc } = ctx;
  const s = scheme(doc.status, doc), b = borderSw(doc);
  const above = doc.sideLegend === 'above';
  const aw = UK_SCHEMES[doc.approach].arm;
  const exits = doc.exits.filter((x) => !isEmptyArm(x)).map((x) => {
    const w = UK_SCHEMES[x.status].arm, t = x.bearing;
    if (Math.abs(t) === 90) {
      const side = sideArm(ctx, x, RING_OUT, EDGE, t > 0 ? 1 : -1);
      const lx = t > 0 ? side.x : -side.x - side.bl.w;
      const ly = above ? -w / 2 - (side.bl.bottomEdge === 'panel' ? 2.5 : 1.5) - side.bl.h : w / 2 + 2.5;
      return { t, w, bl: side.bl, len: side.len, lx, ly, field: `exits.${doc.exits.indexOf(x)}` };
    }
    const bl = block(ctx, x, t < 0 ? -1 : t > 0 ? 1 : 0);
    const len = RING_OUT + 12;
    const tip = polar(0, 0, len, t);
    // Fig 5-2 and 5-4: tiles may sit on a vertical arm; 2.5 from an inclined one (1.5 directly above).
    const gap = t === 0 ? (bl.bottomEdge === 'panel' || bl.descender ? 1.5 : 0) : bl.bottomEdge === 'panel' ? 2.5 : 1.5;
    let lx = tip[0] - bl.w / 2;
    if (t !== 0) lx = tip[0] + (t > 0 ? -bl.w / 3 : -(2 * bl.w) / 3);
    const ly = Math.abs(t) > 90 ? tip[1] + 2.5 : tip[1] - gap - bl.h;
    return { t, w, bl, len, lx, ly, field: `exits.${doc.exits.indexOf(x)}` };
  });
  const last = exits.length ? Math.max(...exits.map((x) => x.t)) : null;
  const breakAt = last === null || last > 150 ? null : (180 + last) / 2;
  const e = extents();
  // Arms and ring stay 4 sw inside the border.
  const art = (x: number, y: number) => e.add(x - 1.5, y - 1.5, 3, 3);
  art(-RING_OUT, -RING_OUT); art(RING_OUT, -RING_OUT); art(-RING_OUT, RING_OUT); art(RING_OUT, RING_OUT);
  exits.forEach((x) => {
    const shoulder = polar(0, 0, x.len - x.w / 2, x.t), p = polar(0, 0, x.w / 2, x.t + 90);
    art(...polar(0, 0, x.len, x.t));
    art(shoulder[0] + p[0], shoulder[1] + p[1]);
    art(shoulder[0] - p[0], shoulder[1] - p[1]);
    e.add(x.lx, x.ly, x.bl.w, x.bl.h);
  });
  const bottom = Math.max(RING_OUT + 8.5, e.box.y1);
  e.add(-aw / 2, 0, aw, bottom);
  const { x0, x1, y0, y1 } = e.box;
  const w = x1 - x0 + 2 * (b + EDGE);
  const h = y1 - y0 + 2 * b + TOP + BOT;
  return {
    w, h,
    draw: (_W, H, ox) => {
      const out = none();
      const gx = ox + b + EDGE - x0;
      const gy = (H - h) / 2 + b + TOP - y0;
      const end = Math.max(bottom, H - b - BOT - gy);
      const ink = symbolInk(doc, s.fg);
      out.nodes.push(part('ring', [path(ringPath(breakAt), ink)], [0, 0]));
      out.nodes.push(part('stem', [path(rrect(-aw / 2, RING_OUT - 2, aw, end - RING_OUT + 2), ink), path(fillets(180, aw), ink)]));
      exits.forEach((x) => {
        out.nodes.push(part(`arm.${x.field}`, [path(armShape(x.t, x.w, x.len), ink), path(fillets(x.t, x.w), ink)], [0, 0]));
        from(x.field, x.bl.draw(x.lx, x.ly, 'left'), out);
      });
      return { nodes: [move(gx, gy, out.nodes)], tiles: out.tiles.map((t) => ({ ...t, x: t.x + gx, y: t.y + gy })) };
    },
  };
}

/* ───────────── flag-type direction sign (Figure 7-1) ───────────── */
export const chevronWidth = (h: number) => (h < 19 ? 3 : h < 27 ? 4 : h < 35 ? 5 : h < 43 ? 6 : h < 51 ? 7 : 8);

function flag(ctx: Ctx): Layout {
  const { doc } = ctx;
  const s = scheme(doc.status, doc), b = borderSw(doc);
  const f = doc.flag;
  const bl = block(ctx, f, f.dir === 'left' ? -1 : 1);
  const dist = f.distance.trim() ? line(ctx, s.font, [{ text: f.distance.trim(), fill: s.fg, font: f.font, prop: 'distance' }]) : null;
  const bottom = bl.bottomEdge === 'panel' ? EDGE : BOT;
  const raw = bl.h + TOP + bottom + 2 * b;
  const h = ctx.up(raw);
  if (h > 59) ctx.issues.push({ level: 'warn', title: 'Flag sign taller than 59 sw', detail: 'Two or more smaller signs are recommended.', ref: 'TSM Ch7 Fig 7-1' });
  const k = 1 / Math.sqrt(3); // the point is cut at 60 degrees
  const W = chevronWidth(h);
  const t1 = b + W / 2, t2 = t1 + W, t3 = t2 + 2;
  const limit = (y: number) => (2 * t3 + Math.abs(h / 2 - y)) * k;
  const blockY = b + TOP + (h - raw) / 2;
  const flip = f.dir === 'right';

  // Furthest point a box must be moved from the tip so that it never crosses the line 2 sw off the chevron.
  const need = (boxes: Box[]) => Math.max(...boxes.map((t) => Math.max(limit(t.y), limit(t.y + t.h)) - t.x));
  const probe = bl.draw(0, blockY);
  const square = bl.panel || bl.topEdge === 'panel' || bl.bottomEdge === 'panel';
  const legendBoxes = square ? [{ x: 0, y: blockY, w: bl.w, h: bl.h }] : probe.tiles;
  const distY = blockY + (bl.h - TILE) / 2;
  // Distances are centred on the block, at least 7 sw from the name, always to its right.
  let uBl: number, uDist = 0, w: number;
  const distW = dist?.w ?? 0;
  if (!flip) {
    uBl = need(legendBoxes);
    uDist = uBl + bl.w + 7;
    w = (dist ? uDist + distW : uBl + bl.w) + EDGE + b;
  } else {
    uDist = dist ? need([{ x: 0, y: distY, w: distW, h: TILE }]) : 0;
    uBl = Math.max(dist ? uDist + distW + 7 : 0, need(square ? legendBoxes : legendBoxes.map((t) => ({ ...t, x: bl.w - t.x - t.w }))));
    w = uBl + bl.w + EDGE + b;
  }
  const d = (h / 2) * k;
  const mirror = (Wd: number, nodes: Node[]) => (flip ? [group(`matrix(-1 0 0 1 ${num(Wd)} 0)`, nodes)] : nodes);
  return {
    w, h,
    plate: (Wd, H) => {
      const outer: Pt[] = [[0, H / 2], [d, 0], [Wd, 0], [Wd, H], [d, H]];
      return mirror(Wd, [
        path(roundedPoly(outer, [1.5, 2 * b, 2 * b, 2 * b, 2 * b]), s.border),
        path(roundedPoly(offsetPoly(outer, b), [0, b, b, b, b]), s.bg),
      ]);
    },
    draw: (Wd, H) => {
      const out = none();
      const yt = b + 1.5; // chevron ends 1.5 inside the border
      const at = (t: number, y: number) => (2 * t + H / 2 - y) * k;
      const mark: Pt[] = [[2 * t1 * k, H / 2], [at(t1, yt), yt], [at(t2, yt), yt], [2 * t2 * k, H / 2], [at(t2, yt), H - yt], [at(t1, yt), H - yt]];
      out.nodes.push(part('arrow.flag', mirror(Wd, [path(poly(mark), symbolInk(doc, s.fg))])));
      from('flag', bl.draw(flip ? Wd - uBl - bl.w : uBl, blockY), out);
      if (dist) from('flag.distance', dist.draw(flip ? Wd - uDist - distW : uDist, distY), out);
      return out;
    },
  };
}

/* ───────────── route confirmatory sign (section 8) ───────────── */
function confirm(ctx: Ctx): Layout {
  const { doc } = ctx;
  const s = scheme(doc.status, doc), b = borderSw(doc);
  const routeText = normaliseRoutes(doc.confirm.route.trim());
  const route = routeText ? line(ctx, s.font, [{ text: routeText, fill: s.route, font: doc.fonts?.['confirm.route'], prop: 'route' }]) : null;
  const dests = doc.confirm.dests.filter((d) => d.name.trim()).map((d) => {
    const name = normaliseRoutes(d.name.trim());
    // A route number on its own line, with no distance, opens a second section.
    const heading = !d.miles.trim() && isRoute(name);
    const rows: Row[] = heading
      ? [{ line: line(ctx, s.font, [{ text: name, fill: s.route, font: d.font, prop: 'names' }]), gap: 0 }]
      : nameRows(ctx, s, [name], [d.alt.trim()], undefined, d.font);
    const miles: Line | null = d.miles.trim() ? line(ctx, s.font, [{ text: d.miles.trim(), fill: s.fg, font: d.font, prop: 'miles' }]) : null;
    return { bl: stackLines(rows), miles, heading, twoLine: rows.length > 1, field: `confirm.dests.${doc.confirm.dests.indexOf(d)}` };
  });
  const distW = Math.max(0, ...dests.map((d) => d.miles?.w ?? 0));
  const nameW = Math.max(0, ...dests.filter((d) => !d.heading).map((d) => d.bl.w));
  const gaps = dests.map((d, i) => {
    if (i === 0) return route ? 1.5 : 0;
    const prev = dests[i - 1];
    if (d.heading) return 4;
    if (prev.heading) return 1.5;
    if (doc.lang === 'cy' || (doc.lang === 'other' && doc.second.style === 'welsh')) return 4;
    if (doc.lang !== 'en') return 2;
    return d.twoLine || prev.twoLine ? 2 : 0;
  });
  const rowsH = dests.reduce((a, d, i) => a + d.bl.h + gaps[i], 0);
  const contentW = Math.max(route?.w ?? 0, nameW + (distW ? 7 + distW : 0), ...dests.map((d) => d.bl.w));
  const w = contentW + 2 * (b + EDGE);
  const h = 2 * b + TOP + (route ? route.h : 0) + rowsH + BOT;
  return {
    w, h,
    draw: (W, _H, _ox, oy) => {
      const out = none();
      const x = b + EDGE;
      let y = b + TOP + oy;
      if (route) { from('confirm.route', route.draw((W - route.w) / 2, y), out); y += route.h; }
      dests.forEach((d, i) => {
        y += gaps[i];
        from(d.field, d.bl.draw(d.heading ? (W - d.bl.w) / 2 : x, y), out);
        // 3.9: distances are centred one above another in their own column.
        if (d.miles) from(d.field, d.miles.draw(W - x - distW + (distW - d.miles.w) / 2, y + (d.bl.h - d.miles.h) / 2), out);
        y += d.bl.h;
      });
      return out;
    },
  };
}

/* ───────────── motorway advance direction sign, main carriageway (section 10, Figures 5-11, 10-2, 10-8) ───────────── */
export type GradeSymbol = { pts: Pt[]; radii: number[] };
/**
 * Outline of the grade separated route symbol (Figure 5-11): stem centre x = 0, stem base y = 0, exit to the left. Both arms
 * are 5 sw wide, the side arm is at 60 degrees with its lower edge meeting the stem 7 sw above the base and at least 24 sw
 * along its centre line, and with no forward destinations the highest parts of the stem and the side arm are level (5.9.5).
 */
function gsj(): GradeSymbol {
  const u: Pt = [-Math.sin(Math.PI / 3), -Math.cos(Math.PI / 3)]; // side arm at 60 degrees to the stem
  const n: Pt = [u[1], -u[0]]; // square to the arm, towards its underside
  const w = 2.5; // half of the 5 sw arm
  // Lower edge meets the stem 7 above the base; centre line is half a width above it.
  const lowerAt: Pt = [-w, -7];
  const cx = lowerAt[0] - n[0] * w, cy = lowerAt[1] - n[1] * w;
  const s0 = (-w - cx) / u[0];
  const start: Pt = [-w, cy + u[1] * s0];
  const tip: Pt = [start[0] + u[0] * 24, start[1] + u[1] * 24];
  const lower: Pt = [tip[0] - u[0] * w + n[0] * w, tip[1] - u[1] * w + n[1] * w];
  const upper: Pt = [tip[0] - u[0] * w - n[0] * w, tip[1] - u[1] * w - n[1] * w];
  const t = (-w - upper[0]) / -u[0];
  const upperAt: Pt = [-w, upper[1] - u[1] * t];
  const top = upper[1]; // stem point level with the top of the side arm
  return {
    pts: [[-w, 0], lowerAt, lower, tip, upper, upperAt, [-w, top + w], [0, top], [w, top + w], [w, 0]],
    radii: [0, 1, 0, 0, 0, 1, 0, 0, 0, 0],
  };
}
export const GSJ: GradeSymbol = gsj();

/** Leftmost x of the route symbol within a band of heights, or null if it does not reach the band. */
function symbolLeft(sym: GradeSymbol, y0: number, y1: number): number | null {
  let min: number | null = null;
  const take = (x: number) => { if (min === null || x < min) min = x; };
  sym.pts.forEach((p, i) => {
    const q = sym.pts[(i + 1) % sym.pts.length];
    if (p[1] >= y0 && p[1] <= y1) take(p[0]);
    for (const y of [y0, y1]) {
      if ((p[1] - y) * (q[1] - y) < 0) take(p[0] + ((y - p[1]) / (q[1] - p[1])) * (q[0] - p[0]));
    }
  });
  return min;
}

function motorway(ctx: Ctx): Layout {
  const { doc } = ctx;
  const s = UK_SCHEMES.motorway, b = borderSw(doc);
  const m = doc.motorway;
  const names = m.arm.names.split('\n').map((v) => v.trim()).filter(Boolean);
  const alts = m.arm.alt.split('\n').map((v) => v.trim()).filter(Boolean);
  const routeText = normaliseRoutes(m.arm.route.trim());
  const rows = nameRows(ctx, s, names, alts, undefined, m.arm.font);
  if (routeText) rows.push({ line: motorwayNumber(ctx, m.arm.bracket ? `(${routeText})` : routeText), gap: rows.length ? 2 : 0 });
  const bl = stackLines(rows);

  const jn = m.junction.trim();
  const patch = jn ? junctionPatch(ctx, jn, doc.fonts?.['motorway.junction']) : null;
  const boxW = patch?.w ?? 0;
  const dist = m.distance.trim() ? line(ctx, s.font, [{ text: `${m.distance.trim()} m`, fill: s.fg, font: doc.fonts?.['motorway.distance'], prop: 'distance' }]) : null;

  const innerBottom = 1.5; // stem base 1.5 above the border
  const bottomRow = patch || dist ? innerBottom - EDGE - TILE : 0;
  const legendBottom = patch ? bottomRow - 5 : innerBottom - (m.arm.bracket ? 4 : EDGE);
  const armTop = Math.min(...GSJ.pts.map((p) => p[1]));
  const innerTop = Math.min(armTop - EDGE, legendBottom - bl.h - TOP);
  const legendY = innerTop + TOP;
  const sym = GSJ;

  // Legend ranged left, every tile at least 2.5 from the symbol (1.5 above it).
  const probe = bl.draw(0, legendY);
  let legendX = -Infinity, limit = Infinity;
  for (const t of probe.tiles) {
    const edge = symbolLeft(sym, t.y - 1.5, t.y + t.h + 1.5);
    if (edge !== null) limit = Math.min(limit, edge - EDGE - (t.x + t.w));
  }
  if (dist) limit = Math.min(limit, -2.5 - 4 - dist.w - (patch ? 7 + boxW : 0));
  legendX = Number.isFinite(limit) ? limit : -bl.w - EDGE - 2.5;
  const symbolMin = Math.min(...sym.pts.map((p) => p[0]));
  const innerLeft = Math.min(legendX - EDGE, symbolMin - EDGE);
  const innerRight = 2.5 + 4; // stem 4 inside the right border
  const left = m.arrow !== 'right';
  // A right-hand exit is the same arrangement turned over, while the lines still read from the left. A short line
  // can then lie nearest the arm, so each tile is cleared again in the turned-over position. `mirror` is where the
  // legend starts, measured to the right of the stem's middle.
  let mirror = -legendX - bl.w;
  if (!left) {
    for (const t of probe.tiles) {
      const edge = symbolLeft(sym, t.y - 1.5, t.y + t.h + 1.5);
      if (edge !== null) mirror = Math.max(mirror, EDGE - edge - t.x);
    }
    if (dist) mirror = Math.max(mirror, (patch ? 2.5 + 4 + 7 + dist.w + boxW : 2.5 + 4 + dist.w) - bl.w);
  }
  const w = (left ? innerRight - innerLeft : Math.max(mirror + bl.w + EDGE, -symbolMin + EDGE) + innerRight) + 2 * b;
  const h = innerBottom - innerTop + 2 * b;
  return {
    w, h,
    draw: (W, H) => {
      const gx = b - innerLeft + (W - w), gy = H - b - innerBottom;
      // The stem's middle, from the left border, on a right-hand exit.
      const sx = b + innerRight;
      const art = left
        ? group(`translate(${num(gx)} ${num(gy)})`, [path(roundedPoly(sym.pts, sym.radii), s.fg)])
        : group(`matrix(-1 0 0 1 ${num(sx)} ${num(gy)})`, [path(roundedPoly(sym.pts, sym.radii), s.fg)]);
      const out: Drawn = { nodes: [part('map', [art])], tiles: [] };
      const lift = gy - (H - h); // legend stays at the top when the sign is rounded up
      if (left) {
        from('motorway.arm', bl.draw(gx + legendX, legendY + lift), out);
        if (patch) from('motorway.junction', patch.draw(gx + legendX, gy + bottomRow), out);
        if (dist) from('motorway.distance', dist.draw(gx - 2.5 - 4 - dist.w, gy + bottomRow), out);
      } else {
        const x0 = sx; // the stem's middle in the turned-over sign
        from('motorway.arm', bl.draw(x0 + mirror, legendY + lift), out);
        if (patch) from('motorway.junction', patch.draw(x0 + mirror + bl.w - boxW, gy + bottomRow), out);
        if (dist) from('motorway.distance', dist.draw(x0 + 2.5 + 4, gy + bottomRow), out);
      }
      return out;
    },
  };
}

/* ───────────── text plate (Figures 2-4, 2-5, 2-7; 16.2.4) ───────────── */
function plate(ctx: Ctx): Layout {
  const { doc } = ctx;
  const s = scheme(doc.status, doc), b = borderSw(doc);
  // A blank line starts a new message, set 2 sw below the last (2.5.3).
  const messages = (v: string) => v.split(/\n\s*\n/).map((m) => m.split('\n').map((t) => t.trim()).filter(Boolean)).filter((m) => m.length);
  const language = (v: string, second: boolean): Row[] => messages(v).flatMap((m, i) =>
    m.map((t, j) => ({ line: line(ctx, s.font, [{ text: t, fill: second ? secondFill(doc, s) : s.fg, second, font: doc.plate.font, size: second ? secondSize(doc) : englishSize(doc), prop: second ? 'alt' : 'lines' }]), gap: i && !j ? 2 : 0 })));
  const first = language(doc.plate.lines, false);
  const other = doc.lang === 'en' ? [] : language(doc.plate.alt, true);
  const secondFirst = doc.lang === 'cy' || doc.lang === 'gd' || (doc.lang === 'other' && doc.second.order === 'above');
  const [upper, lower] = secondFirst ? [other, first] : [first, other];
  if (upper.length && lower.length) lower[0] = { ...lower[0], gap: 3 };
  const bl = stackLines([...upper, ...lower]);
  const text = [doc.plate.lines, other.length ? doc.plate.alt : ''].join('');
  const capitals = text === text.toLocaleUpperCase('en-GB');
  const top = capitals ? 2.8 : TOP, bottom = capitals ? 1.2 : BOT;
  const w = bl.w + 2 * (b + EDGE), h = bl.h + 2 * b + top + bottom;
  return {
    w, h,
    draw: (W, _H, _ox, oy) => {
      const out = none();
      from('plate', bl.draw((W - bl.w) / 2, b + top + oy, 'centre'), out);
      return out;
    },
  };
}

const LAYOUTS = { stack, junction, roundabout, flag, confirm, motorway, lanes, plate };
/** A lane sign laid out as a gantry face (TSM 9.1.4). */
const pick = (doc: UkDoc) => (doc.type === 'lanes' && doc.lanes.layout === 'over' ? overhead : null);

/** Table 2-1: faces grow to a multiple of Z, 5% of the x-height rounded up to 5 mm. */
export const roundingZ = (xh: number) => Math.ceil((xh * 0.05) / 5 - 1e-9) * 5;

export function layoutUk(chosen: UkDoc, pad?: { l: number; t: number; r: number; b: number }): Scene & { missing: string[]; rawMm: [number, number] } {
  // A motorway sign is blue and a lane sign takes its own road, whatever was picked for other sign types.
  const doc: UkDoc = { ...chosen, status: roadOf(chosen) };
  const sw = doc.xh / 4, Z = roundingZ(doc.xh);
  const up = (v: number) => (Math.ceil((v * sw) / Z - 1e-6) * Z) / sw;
  const ctx: Ctx = { doc, missing: new Set(), issues: [], up };
  // Official artwork has its own layout (official.ts).
  const type = doc.type === 'custom' || doc.type === 'official' || doc.type === 'free' ? 'plate' : doc.type;
  const lay = (pick(doc) ?? LAYOUTS[type])(ctx);
  const W0 = up(lay.w), H0 = up(lay.h);
  const p = pad ?? { l: 0, t: 0, r: 0, b: 0 };
  const W = W0 + p.l + p.r, H = H0 + p.t + p.b;
  const inner = lay.draw(W0, H0, (W0 - lay.w) / 2, (H0 - lay.h) / 2);
  const face = p.l || p.t ? { nodes: [move(p.l, p.t, inner.nodes)], tiles: inner.tiles.map((t) => ({ ...t, x: t.x + p.l, y: t.y + p.t })) } : inner;
  const nodes = [...(lay.plate ?? rectPlate(doc))(W, H), ...face.nodes];
  const Wmm = W * sw, Hmm = H * sw;
  const s = scheme(doc.status, doc), b = borderSw(doc);
  const issues: Issue[] = [...new Map(ctx.issues.map((i) => [i.title, i])).values()];
  return {
    w: W, h: H, unitMm: sw, unit: 'sw', nodes, tiles: face.tiles, issues,
    missing: [...ctx.missing], rawMm: [lay.w * sw, lay.h * sw],
    specs: [
      ['Width', `${Math.round(Wmm)} mm`],
      ['Height', `${Math.round(Hmm)} mm`],
      ['Area', `${((Wmm * Hmm) / 1e6).toFixed(2)} m²`],
      ['x-height', `${doc.xh} mm`],
      ['Capital height', `${num(doc.xh * 1.4)} mm`],
      ['Stroke width (sw)', `${num(sw)} mm`],
      ['Size in sw', `${num(Math.round(W * 10) / 10)} × ${num(Math.round(H * 10) / 10)}`],
      ['Border', `${num(b * sw)} mm (${num(b)} sw)`],
      ['Corner radius', `${num(b * 2 * sw)} mm`],
      ['Rounded to', `${Z} mm steps`],
      ['Background', s.bg],
      ['Legend', s.fg],
      ['Alphabet', s.font === 'transport-medium' ? 'Transport Medium' : 'Transport Heavy'],
    ],
  };
}

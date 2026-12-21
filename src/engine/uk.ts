/** UK sign layouts. Lengths are stroke widths (sw = x-height / 4) until the frame converts to millimetres. */
import { UK } from './colors';
import { rrect, roundedPoly, offsetPoly, poly, polar, num, type Pt } from './geom';
import { path, move, group, type Node, type Scene, type Box } from './scene';
import { UK_SCHEMES } from './colors';
import {
  TILE, BORDER, EDGE, TOP, BOT, scheme, borderSw, line, block, stackLines, isEmptyArm, arrowAt, arrowSize, textDrawn,
  type Ctx, type Drawn, type Block,
} from './uk-common';
import type { Arm, UkDoc } from './model';

interface Layout {
  w: number;
  h: number;
  /** Draws the face; W and H are the rounded-up size, (ox, oy) shifts the content to the centre of it. */
  draw: (W: number, H: number, ox: number, oy: number) => Drawn;
  /** Plate outline if it is not a plain rounded rectangle. */
  plate?: (W: number, H: number) => Node[];
}

const rectPlate = (doc: UkDoc) => (W: number, H: number): Node[] => {
  const s = scheme(doc.status, doc), b = borderSw(doc);
  return [path(rrect(0, 0, W, H, b * 2), s.border), path(rrect(b, b, W - 2 * b, H - 2 * b, b), s.bg)];
};

/* ───────────── stack-type advance direction sign ───────────── */
function stack(ctx: Ctx): Layout {
  const { doc } = ctx;
  const s = scheme(doc.status, doc), b = borderSw(doc);
  const rows = doc.rows.filter((r) => !isEmptyArm(r)).map((r) => {
    const bl = block(ctx, r);
    const length = r.angle === 0 && bl.h <= 16 ? 14 : 16;
    const size = arrowSize(length, r.angle);
    const core = Math.max(bl.h + TOP + BOT, size.h + EDGE * 2);
    return { r, bl, length, size, core, right: r.angle > 0 };
  });
  const colL = Math.max(0, ...rows.filter((r) => !r.right).map((r) => r.size.w));
  const legendX = colL ? colL + EDGE : 0;
  const innerW = Math.max(16, ...rows.map((r) => legendX + r.bl.w + (r.right ? EDGE + r.size.w : 0)));
  const title = doc.junctionName.trim() ? line(ctx, s.font, [{ text: doc.junctionName.trim(), fill: s.fg }]) : null;
  const dist = doc.distance.trim() ? line(ctx, s.font, [{ text: doc.distance.trim(), fill: s.fg }]) : null;
  const w = Math.max(innerW, title?.w ?? 0, dist?.w ?? 0) + 2 * (b + EDGE);
  const titleH = title ? TOP + TILE + BOT + 1.5 : 0;
  const distH = dist ? TOP + TILE + BOT + 1 : 0;
  const h = 2 * b + titleH + rows.reduce((a, r, i) => a + r.core + (i ? 1 : 0), 0) + distH;
  return {
    w, h,
    draw: (W, _H, _ox, oy) => {
      const out: Drawn = { nodes: [], tiles: [] };
      const left = b + EDGE, right = W - b - EDGE;
      let y = b + oy;
      if (title) {
        textDrawn(title.draw((W - title.w) / 2, y + TOP), out);
        y += TOP + TILE + BOT;
        out.nodes.push(path(rrect(b, y, W - 2 * b, 1.5), s.border));
        y += 1.5;
      }
      rows.forEach((row, i) => {
        if (i) { out.nodes.push(path(rrect(b, y, W - 2 * b, 1), s.border)); y += 1; }
        const top = y + TOP + (row.core - TOP - BOT - row.bl.h) / 2;
        textDrawn(row.bl.draw(left + legendX, top), out);
        const cx = row.right ? right - row.size.w / 2 : left + colL / 2;
        const a = arrowAt(cx, y + row.core / 2, row.length, row.r.angle);
        const fill = row.bl.panel ? s.fg : s.fg;
        out.nodes.push(path(poly(a.pts), fill));
        y += row.core;
      });
      if (dist) {
        out.nodes.push(path(rrect(b, y, W - 2 * b, 1), s.border));
        textDrawn(dist.draw((W - dist.w) / 2, y + 1 + TOP), out);
      }
      return out;
    },
  };
}

/* ───────────── map-type: side legends ───────────── */
interface SideArm { a: Arm; bl: Block; w: number; len: number; x: number }
function sideArm(ctx: Ctx, a: Arm, inner: number, minLen: number): SideArm {
  const bl = block(ctx, a);
  const x0 = inner + EDGE;
  // The arm reaches two thirds of the way along its longest legend line.
  const len = Math.max(minLen, x0 + (2 / 3) * bl.w);
  return { a, bl, w: UK_SCHEMES[a.status].arm, len, x: len - (2 / 3) * bl.w };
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

/* ───────────── map-type advance direction sign (junction) ───────────── */
function junction(ctx: Ctx): Layout {
  const { doc } = ctx;
  const s = scheme(doc.status, doc), b = borderSw(doc);
  const sh = UK_SCHEMES[doc.approach].arm / 2;
  const { ahead, left, right } = doc.junction;
  const above = doc.sideLegend === 'above';
  const L = isEmptyArm(left) ? null : sideArm(ctx, left, sh, sh + 12);
  const R = isEmptyArm(right) ? null : sideArm(ctx, right, sh, sh + 12);
  const F = isEmptyArm(ahead) ? null : { bl: block(ctx, ahead), h: UK_SCHEMES[ahead.status].arm / 2 };
  const hl = L ? L.w / 2 : 0, hr = R ? R.w / 2 : 0, hs = Math.max(hl, hr);
  const legendY = (m: SideArm) => (above ? -m.w / 2 - EDGE - m.bl.h : m.w / 2 + EDGE);
  const gapUp = L?.bl.panel || R?.bl.panel ? 14 : 12;
  let fwdBottom = -Math.max(hs + gapUp, 12.5 + EDGE);
  if (above) for (const m of [L, R]) if (m) fwdBottom = Math.min(fwdBottom, legendY(m) - 4);
  const tip = F ? fwdBottom + EDGE : -hs;
  let bottom = Math.max(hs, sh) + 8.5;
  if (!above) for (const m of [L, R]) if (m) bottom = Math.max(bottom, legendY(m) + m.bl.h);

  // One outline for the stem and arms, with 1 sw fillets where they meet.
  const pts: Pt[] = [], rad: number[] = [];
  const add = (x: number, y: number, r = 0) => { pts.push([x, y]); rad.push(r); };
  add(-sh, bottom);
  const fh = F ? F.h : 0;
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
  } else {
    if (F) { add(fh, F && fh !== sh ? 0 : -hl); if (fh !== sh) add(sh, 0); }
  }
  add(sh, bottom);

  const e = extents();
  pts.forEach(([x, y]) => e.add(x, y));
  if (L) e.add(-L.x - L.bl.w, legendY(L), L.bl.w, L.bl.h);
  if (R) e.add(R.x, legendY(R), R.bl.w, R.bl.h);
  if (F) e.add(-F.bl.w / 2, fwdBottom - F.bl.h, F.bl.w, F.bl.h);
  const { x0, x1, y0 } = e.box;
  const topPad = F ? TOP : EDGE, botPad = BOT;
  const w = x1 - x0 + 2 * (b + EDGE);
  const h = e.box.y1 - y0 + 2 * b + topPad + botPad;
  return {
    w, h,
    draw: (_W, H, ox) => {
      const out: Drawn = { nodes: [], tiles: [] };
      const gx = ox + b + EDGE - x0;
      // Extra height from rounding goes above the drawing and into the stem.
      const gy = (H - h) / 2 + b + topPad - y0;
      const stemEnd = H - b - BOT - gy;
      const full = pts.map(([x, y]) => [x, y === bottom ? Math.max(bottom, stemEnd) : y] as Pt);
      out.nodes.push(path(roundedPoly(full, rad), s.fg));
      if (L) textDrawn(L.bl.draw(-L.x - L.bl.w, legendY(L), 'left'), out);
      if (R) textDrawn(R.bl.draw(R.x, legendY(R), 'left'), out);
      if (F) textDrawn(F.bl.draw(-F.bl.w / 2, fwdBottom - F.bl.h, 'centre'), out);
      return { nodes: [move(gx, gy, out.nodes)], tiles: out.tiles.map((t) => ({ ...t, x: t.x + gx, y: t.y + gy })) };
    },
  };
}

/* ───────────── map-type advance direction sign (roundabout) ───────────── */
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
      const side = sideArm(ctx, x, RING_OUT, RING_OUT + 12);
      const lx = t > 0 ? side.x : -side.x - side.bl.w;
      const ly = above ? -w / 2 - EDGE - side.bl.h : w / 2 + EDGE;
      return { t, w, bl: side.bl, len: side.len, lx, ly, align: 'left' as const };
    }
    const bl = block(ctx, x);
    const len = RING_OUT + 12.5;
    const tip = polar(0, 0, len, t);
    let lx = tip[0] - bl.w / 2, ly = tip[1] - EDGE - bl.h;
    if (t !== 0) lx = tip[0] + (t > 0 ? -bl.w / 3 : -(2 * bl.w) / 3);
    if (Math.abs(t) > 90) ly = tip[1] + EDGE;
    return { t, w, bl, len, lx, ly, align: 'centre' as const };
  });
  const last = exits.length ? Math.max(...exits.map((x) => x.t)) : null;
  const breakAt = last === null || last > 150 ? null : (180 + last) / 2;
  const e = extents();
  e.add(-RING_OUT, -RING_OUT, RING_OUT * 2, RING_OUT * 2);
  exits.forEach((x) => {
    const tip = polar(0, 0, x.len, x.t), p = polar(0, 0, x.w / 2, x.t + 90);
    e.add(tip[0], tip[1]);
    e.add(polar(0, 0, x.len - x.w / 2, x.t)[0] + p[0], polar(0, 0, x.len - x.w / 2, x.t)[1] + p[1]);
    e.add(polar(0, 0, x.len - x.w / 2, x.t)[0] - p[0], polar(0, 0, x.len - x.w / 2, x.t)[1] - p[1]);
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
      const out: Drawn = { nodes: [], tiles: [] };
      const gx = ox + b + EDGE - x0;
      const gy = (H - h) / 2 + b + TOP - y0;
      const end = Math.max(bottom, H - b - BOT - gy);
      out.nodes.push(path(ringPath(breakAt), s.fg));
      out.nodes.push(path(rrect(-aw / 2, RING_OUT - 2, aw, end - RING_OUT + 2), s.fg), path(fillets(180, aw), s.fg));
      exits.forEach((x) => {
        out.nodes.push(path(armShape(x.t, x.w, x.len), s.fg), path(fillets(x.t, x.w), s.fg));
        textDrawn(x.bl.draw(x.lx, x.ly, x.align), out);
      });
      return { nodes: [move(gx, gy, out.nodes)], tiles: out.tiles.map((t) => ({ ...t, x: t.x + gx, y: t.y + gy })) };
    },
  };
}

/* ───────────── flag-type direction sign ───────────── */
function flag(ctx: Ctx): Layout {
  const { doc } = ctx;
  const s = scheme(doc.status, doc), b = borderSw(doc);
  const f = doc.flag;
  const bl = block(ctx, f, [f.distance.trim()]);
  const h = bl.h + TOP + BOT + 2 * b;
  const k = 1 / Math.sqrt(3);
  const depth = (h / 2) * k;
  const hc = h - 6, dc = (hc / 2) * k;
  const legendX = 3.25 + 2 * dc + 3;
  const w = legendX + bl.w + EDGE + b;
  const flip = f.dir === 'right';
  const mirror = (W: number, nodes: Node[]) => (flip ? [group(`matrix(-1 0 0 1 ${num(W)} 0)`, nodes)] : nodes);
  return {
    w, h,
    plate: (W, H) => {
      const d = (H / 2) * k;
      const outer: Pt[] = [[0, H / 2], [d, 0], [W, 0], [W, H], [d, H]];
      return mirror(W, [
        path(roundedPoly(outer, [1.5, 1.5, 2 * b, 2 * b, 1.5]), s.border),
        path(roundedPoly(offsetPoly(outer, b), [1.5, 1.5, b, b, 1.5]), s.bg),
      ]);
    },
    draw: (W, H, _ox, oy) => {
      const out: Drawn = { nodes: [], tiles: [] };
      const chc = H - 6, d = (chc / 2) * k, x = 3.25;
      const mark: Pt[] = [[x, H / 2], [x + d, 3], [x + 2 * d, 3], [x + d, H / 2], [x + 2 * d, H - 3], [x + d, H - 3]];
      out.nodes.push(...mirror(W, [path(roundedPoly(mark, [0.4, 0.4, 0.4, 0.4, 0.4, 0.4]), s.fg)]));
      const extra = 2 * d - 2 * dc;
      textDrawn(bl.draw(flip ? W - legendX - extra - bl.w : legendX + extra, b + TOP + oy, flip ? 'right' : 'left'), out);
      return out;
    },
  };
}

/* ───────────── route confirmatory sign ───────────── */
function confirm(ctx: Ctx): Layout {
  const { doc } = ctx;
  const s = scheme(doc.status, doc), b = borderSw(doc);
  const route = doc.confirm.route.trim() ? line(ctx, s.font, [{ text: doc.confirm.route.trim(), fill: s.route }]) : null;
  const rows = doc.confirm.dests.filter((d) => d.name.trim()).map((d) => {
    const alt = doc.lang !== 'en' && d.alt.trim() && d.alt.trim() !== d.name.trim()
      ? line(ctx, s.font, [{ text: d.alt.trim(), fill: doc.lang === 'gd' ? (s.bg === UK.white.hex ? UK.green.hex : UK.yellow.hex) : s.fg }])
      : null;
    return {
      alt,
      name: line(ctx, s.font, [{ text: d.name.trim(), fill: s.fg }]),
      miles: line(ctx, s.font, [{ text: d.miles.trim(), fill: s.fg }]),
    };
  });
  const distW = Math.max(0, ...rows.map((r) => r.miles.w));
  const nameW = Math.max(0, ...rows.map((r) => Math.max(r.name.w, r.alt?.w ?? 0)));
  const contentW = Math.max(route?.w ?? 0, nameW + 7 + distW);
  const rowsH = rows.reduce((a, r, i) => a + TILE + (r.alt ? TILE : 0) + (i && doc.lang !== 'en' ? 2 : 0), 0);
  const w = contentW + 2 * (b + EDGE);
  const h = 2 * b + TOP + (route ? TILE + 2 : 0) + rowsH + BOT;
  return {
    w, h,
    draw: (W, _H, _ox, oy) => {
      const out: Drawn = { nodes: [], tiles: [] };
      const x = b + EDGE;
      let y = b + TOP + oy;
      if (route) { textDrawn(route.draw((W - route.w) / 2, y), out); y += TILE + 2; }
      rows.forEach((r, i) => {
        if (i && doc.lang !== 'en') y += 2;
        if (r.alt) { textDrawn(r.alt.draw(x, y), out); y += TILE; }
        textDrawn(r.name.draw(x, y), out);
        textDrawn(r.miles.draw(W - x - r.miles.w, y), out);
        y += TILE;
      });
      return out;
    },
  };
}

/* ───────────── motorway junction advance direction sign ───────────── */
function motorway(ctx: Ctx): Layout {
  const { doc } = ctx;
  const s = scheme(doc.status, doc), b = borderSw(doc);
  const m = doc.motorway;
  const bl = block(ctx, { ...m.arm, names: m.arm.names });
  // Route number goes above the destinations on a motorway sign.
  const own = scheme(m.arm.status, doc);
  const panel = own.bg !== s.bg;
  const face = panel ? own : s;
  const names = m.arm.names.split('\n').map((v) => v.trim()).filter(Boolean);
  const inner = stackLines([
    ...(m.arm.route.trim() ? [{ line: line(ctx, face.font, [{ text: m.arm.route.trim(), fill: face.route }]), gap: 0 }] : []),
    ...names.map((n) => ({ line: line(ctx, face.font, [{ text: n, fill: face.fg }]), gap: 0 })),
  ]);
  const dest: Block = panel
    ? {
        w: inner.w + 3, h: inner.h + 2, panel: true,
        draw: (x, y) => {
          const d = inner.draw(x + 1.5, y + 1.5);
          return { nodes: [path(rrect(x, y, inner.w + 3, inner.h + 2, 1.5), own.border), path(rrect(x + 0.5, y + 0.5, inner.w + 2, inner.h + 1, 1), own.bg), ...d.nodes], tiles: d.tiles };
        },
      }
    : m.arm.route.trim() || names.length ? inner : bl;
  const jn = m.junction.trim() ? line(ctx, 'transport-medium', [{ text: m.junction.trim(), fill: UK.white.hex, size: 0.8 }]) : null;
  const boxW = jn ? Math.max(jn.w + 2.4, 8) : 0, boxH = jn ? 8 : 0;
  const dist = m.distance.trim() ? line(ctx, s.font, [{ text: `${m.distance.trim()} m`, fill: s.fg }]) : null;
  const size = m.arrow === 'none' ? null : arrowSize(16, m.arrow === 'left' ? -45 : 45);
  const colW = size ? size.w + EDGE : 0;
  const lastW = boxW + (boxW && dist ? 7 : 0) + (dist?.w ?? 0);
  const contentW = Math.max(colW + dest.w, lastW);
  const top = Math.max(dest.h, size?.h ?? 0);
  const last = jn || dist ? TILE + 1 : 0;
  const w = contentW + 2 * (b + EDGE);
  const h = 2 * b + TOP + top + last + BOT;
  return {
    w, h,
    draw: (W, H, ox, oy) => {
      const out: Drawn = { nodes: [], tiles: [] };
      const x = b + EDGE;
      const y = b + TOP + oy;
      const lx = m.arrow === 'left' ? x + colW : x;
      textDrawn(dest.draw(lx + (m.arrow === 'none' ? ox : 0), y), out);
      if (size) {
        const cx = m.arrow === 'left' ? x + size.w / 2 : W - x - size.w / 2;
        out.nodes.push(path(poly(arrowAt(cx, y + top / 2, 16, m.arrow === 'left' ? -45 : 45).pts), s.fg));
      }
      const by = H - b - BOT - TILE - oy;
      if (jn) {
        out.nodes.push(path(rrect(x, by, boxW, boxH, 1.5), UK.white.hex), path(rrect(x + 0.5, by + 0.5, boxW - 1, boxH - 1, 1), UK.black.hex));
        textDrawn(jn.draw(x + (boxW - jn.w) / 2, by), out);
      }
      if (dist) textDrawn(dist.draw(W - x - dist.w, by), out);
      return out;
    },
  };
}

/* ───────────── text plate ───────────── */
function plate(ctx: Ctx): Layout {
  const { doc } = ctx;
  const s = scheme(doc.status, doc), b = borderSw(doc);
  const lines = (v: string) => v.split('\n').map((t) => t.trim()).filter(Boolean).map((t) => ({ line: line(ctx, s.font, [{ text: t, fill: s.fg }]), gap: 0 }));
  const en = lines(doc.plate.lines);
  const alt = doc.lang === 'en' ? [] : lines(doc.plate.alt);
  if (alt.length && en.length) en[0].gap = 3;
  const bl = stackLines([...alt, ...en]);
  const w = bl.w + 2 * (b + EDGE), h = bl.h + 2 * b + TOP + BOT;
  return { w, h, draw: (W, _H, _ox, oy) => bl.draw((W - bl.w) / 2, b + TOP + oy, 'centre') };
}

const LAYOUTS = { stack, junction, roundabout, flag, confirm, motorway, plate };

/** Sign faces grow to a multiple of Z = 5% of the x-height, rounded up to 5 mm. */
export const roundingZ = (xh: number) => Math.ceil((xh * 0.05) / 5 - 1e-9) * 5;

export function layoutUk(doc: UkDoc): Scene & { missing: string[]; rawMm: [number, number] } {
  const ctx: Ctx = { doc, missing: new Set() };
  const type = doc.type === 'custom' ? 'plate' : doc.type;
  const lay = LAYOUTS[type](ctx);
  const sw = doc.xh / 4, Z = roundingZ(doc.xh);
  const up = (v: number) => (Math.ceil((v * sw) / Z - 1e-6) * Z) / sw;
  const W = up(lay.w), H = up(lay.h);
  const face = lay.draw(W, H, (W - lay.w) / 2, (H - lay.h) / 2);
  const nodes = [...(lay.plate ?? rectPlate(doc))(W, H), ...face.nodes];
  const Wmm = W * sw, Hmm = H * sw;
  const s = scheme(doc.status, doc), b = borderSw(doc);
  return {
    w: W, h: H, unitMm: sw, unit: 'sw', nodes, tiles: face.tiles as Box[], issues: [],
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

export { BORDER };

/**
 * Diagrams 873 and 874 (additional traffic joining ahead) with another number of lanes on the main road.
 *
 * TSRGD 2016 Schedule 11 Part 2 item 14 gives both diagrams the variants 1, 2, 6, 26 and 27 of Part 5, and
 * paragraph 6 of Part 5 says the symbols and arrows that show the road layout may be varied. So the layout may
 * follow the junction. Only the lane count changes here: every shape already on the drawing is the DfT's own,
 * moved and stretched but not redrawn, and each added lane arrow is a copy of the drawing's own.
 *
 * 873 is the sign for drivers on the main road (a slip road joins from the left, its right-hand lane merging and
 * its left-hand lane becoming a new lane); 874 is the sign for drivers on that slip road. The Government's
 * "Know your traffic signs" shows them as a pair.
 */

interface Seg { c: 'M' | 'L' | 'C' | 'Z'; p: number[] }
interface Piece { attrs: string; fill: string; segs: Seg[] }
interface Box { x0: number; y0: number; x1: number; y1: number }

/** The drawings this applies to, with the lanes they show on the main road and the most that keeps the drawing sound. */
export const LANE_JOIN: Record<string, { base: number; max: number }> = {
  '873+876': { base: 2, max: 6 },
  '874': { base: 2, max: 3 },
};
/** What one more lane adds to the view box, in view box units: the width of 873 and the height of 874. */
export const LANE_EXTENT: Record<string, { w: number; h: number }> = {
  '873+876': { w: 55.27, h: 0 },
  '874': { w: 0, h: 38.543 },
};

export const laneCount = (code: string, lanes: number | undefined) => {
  const r = LANE_JOIN[code];
  return r ? Math.min(r.max, Math.max(r.base, Math.round(lanes ?? r.base))) : 0;
};

function parse(d: string): Seg[] {
  const out: Seg[] = [];
  let x = 0, y = 0, sx = 0, sy = 0;
  for (const m of d.matchAll(/([MLHVCZ])([^MLHVCZ]*)/g)) {
    const c = m[1];
    const n = (m[2].match(/-?\d*\.?\d+(?:e[-+]?\d+)?/gi) ?? []).map(Number);
    if (c === 'M') {
      out.push({ c: 'M', p: [n[0], n[1]] }); x = sx = n[0]; y = sy = n[1];
      for (let i = 2; i < n.length; i += 2) { out.push({ c: 'L', p: [n[i], n[i + 1]] }); x = n[i]; y = n[i + 1]; }
    } else if (c === 'L') for (let i = 0; i < n.length; i += 2) { out.push({ c: 'L', p: [n[i], n[i + 1]] }); x = n[i]; y = n[i + 1]; }
    else if (c === 'H') n.forEach((v) => { out.push({ c: 'L', p: [v, y] }); x = v; });
    else if (c === 'V') n.forEach((v) => { out.push({ c: 'L', p: [x, v] }); y = v; });
    else if (c === 'C') for (let i = 0; i < n.length; i += 6) { out.push({ c: 'C', p: n.slice(i, i + 6) }); x = n[i + 4]; y = n[i + 5]; }
    else { out.push({ c: 'Z', p: [] }); x = sx; y = sy; }
  }
  return out;
}
const r2 = (v: number) => +v.toFixed(2);
const emit = (segs: Seg[]) => segs.map((s) => s.c + s.p.map(r2).join(' ')).join('');
/** Every point of the path, control points too. */
const points = (segs: Seg[]) => segs.flatMap((s) => Array.from({ length: s.p.length / 2 }, (_, i) => [s.p[2 * i], s.p[2 * i + 1]] as const));
const bounds = (segs: Seg[]): Box => {
  const pts = points(segs);
  return { x0: Math.min(...pts.map((p) => p[0])), y0: Math.min(...pts.map((p) => p[1])), x1: Math.max(...pts.map((p) => p[0])), y1: Math.max(...pts.map((p) => p[1])) };
};
const move = (segs: Seg[], f: (x: number, y: number, i: number) => readonly [number, number]): Seg[] => {
  let i = 0;
  return segs.map((s) => ({ c: s.c, p: s.p.flatMap((_, k) => (k % 2 ? [] : f(s.p[k], s.p[k + 1], i++))) }));
};
const isWhite = (p: Piece) => /^#fff(fff)?$/i.test(p.fill);
const hasCurve = (p: Piece) => p.segs.some((s) => s.c === 'C');

function read(svg: string): { w: number; h: number; scale: string; pieces: Piece[] } | null {
  const vb = /viewBox="0 0 ([\d.]+) ([\d.]+)"/.exec(svg);
  const scale = /<g transform="([^"]+)">/.exec(svg)?.[1];
  if (!vb || !scale) return null;
  const pieces = [...svg.matchAll(/<path ([^>]*?)\/?>/g)].map(([, attrs]) => ({
    attrs,
    fill: /(?:^|\s)fill="([^"]*)"/.exec(attrs)?.[1] ?? '#000000',
    segs: parse(/(?:^|\s)d="([^"]*)"/.exec(attrs)?.[1] ?? ''),
  }));
  return { w: +vb[1], h: +vb[2], scale, pieces };
}
function write(w: number, h: number, scale: string, pieces: Piece[]): string {
  const body = pieces.map((p) => `<path ${p.attrs.replace(/(^|\s)d="[^"]*"/, `$1d="${emit(p.segs)}"`)}/>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${r2(w)} ${r2(h)}"><g transform="${scale}">${body}</g></svg>`;
}

/**
 * The drawing with `lanes` lanes on the main road. Null when the drawing is not one of these or its parts are not
 * found where they are expected, so that a changed drawing is never half redrawn.
 */
export function laneJoinSvg(code: string, svg: string, lanes: number): { svg: string; vw: number; vh: number } | null {
  const rule = LANE_JOIN[code];
  const art = rule && read(svg);
  if (!rule || !art) return null;
  const e = laneCount(code, lanes) - rule.base;
  if (e <= 0) return { svg, vw: art.w, vh: art.h };
  const k = +/scale\(([\d.]+)\)/.exec(art.scale)![1];
  const out = code === '874' ? slipRoad(art.pieces, e, art.w / k) : mainRoad(art.pieces, e);
  if (!out) return null;
  const vw = art.w + out.dx * k, vh = art.h + out.dy * k;
  return { svg: write(vw, vh, art.scale, out.pieces), vw, vh };
}

/** 873: the lanes are vertical, so the drawing is stretched to the right and each new lane is another arrow. */
function mainRoad(pieces: Piece[], e: number): { pieces: Piece[]; dx: number; dy: number } | null {
  const arrows = pieces.map((p, i) => ({ i, b: bounds(p.segs), p })).filter(({ p, b }) => isWhite(p) && p.segs.length === 10 && !hasCurve(p) && b.y1 - b.y0 > 3 * (b.x1 - b.x0));
  if (arrows.length < 2) return null;
  const sorted = [...arrows].sort((a, b) => a.b.x0 - b.b.x0);
  const last = sorted[sorted.length - 1], prev = sorted[sorted.length - 2];
  const pitch = (last.b.x0 + last.b.x1) / 2 - (prev.b.x0 + prev.b.x1) / 2;
  const reach = last.b.x1 + 1, floor = Math.max(...arrows.map((a) => a.b.y1));
  const S = e * pitch;
  const moved = pieces.map((p, i) => {
    const b = bounds(p.segs);
    // The board, its border and the panel under it are the pieces that are not white, and the first white one is its edge.
    if (!isWhite(p) || i === 0) return { ...p, segs: move(p.segs, (x, y) => [x > reach ? x + S : x, y]) };
    // The wording under the arrows stays in the middle.
    if (b.y0 > floor) return { ...p, segs: move(p.segs, (x, y) => [x + S / 2, y]) };
    return p;
  });
  for (let n = 1; n <= e; n++) moved.push({ ...last.p, segs: move(last.p.segs, (x, y) => [x + n * pitch, y]) });
  return { pieces: moved, dx: S, dy: 0 };
}

/**
 * 874: the main road runs up and to the left at 45 degrees, so a new lane is one more arrow along the same slant.
 * The drawing grows at the top, and the slanted edge of the road moves out with it, one lane's width.
 * The arrows end level with each other at the right, so each lane is a little shorter than the one before it; that
 * is why one extra lane is the most this drawing takes.
 */
function slipRoad(pieces: Piece[], e: number, width: number): { pieces: Piece[]; dx: number; dy: number } | null {
  if (pieces.length !== 18 || e > 1) return null;
  const diag = pieces.map((p, i) => ({ i, b: bounds(p.segs), p })).filter(({ p, b }) => isWhite(p) && p.segs.length === 10 && !hasCurve(p) && b.x1 - b.x0 > 0.4 * width && Math.abs((b.x1 - b.x0) - (b.y1 - b.y0)) < 0.1 * (b.x1 - b.x0));
  if (diag.length !== 2) return null;
  const [top, second] = [...diag].sort((a, b) => a.b.y0 - b.b.y0);
  const lane = { x: top.b.x0 - second.b.x0, y: top.b.y0 - second.b.y0 };
  const D = e * -lane.y;
  const panel = pieces[2];
  const pts = points(panel.segs);
  const topY = Math.min(...pts.map((p) => p[1])), rightX = Math.max(...pts.map((p) => p[0]));
  const a = pts.filter((p) => Math.abs(p[1] - topY) < 1).sort((p, q) => q[0] - p[0])[0];
  const b = pts.filter((p) => Math.abs(p[0] - rightX) < 1 && p !== a).sort((p, q) => p[1] - q[1])[0];
  if (!a || !b) return null;
  const slope = (b[1] - a[1]) / (b[0] - a[0]);
  const aNew = [a[0] + e * lane.x, a[1]] as const;
  const bNew = [rightX, aNew[1] + (rightX - aNew[0]) * slope] as const;
  const same = (p: readonly number[], q: readonly number[]) => Math.abs(p[0] - q[0]) < 0.01 && Math.abs(p[1] - q[1]) < 0.01;
  const edge = 300;
  const moved = pieces.map((p, i) => {
    if (i < 2) return { ...p, segs: move(p.segs, (x, y) => [x, y > edge ? y + D : y]) };
    if (i === 2) {
      const segs = move(p.segs, (x, y) => (same([x, y], a) ? aNew : same([x, y], b) ? bNew : [x, y > 200 ? y + D : y]));
      // The slanted edge is drawn as a curve whose control points lie along it, so they move onto the new edge.
      const at = (t: number) => [aNew[0] + (bNew[0] - aNew[0]) * t, aNew[1] + (bNew[1] - aNew[1]) * t];
      return { ...p, segs: segs.map((sg) => (sg.c === 'C' && same(sg.p.slice(4), bNew) ? { c: sg.c, p: [...at(1 / 3), ...at(2 / 3), ...bNew] } : sg)) };
    }
    return { ...p, segs: move(p.segs, (x, y) => [x, y + D]) };
  });
  // One more arrow in each lane's step: the head moves up the slant, the tail stays level with the others at the right.
  const [pt, ps] = [points(top.p.segs), points(second.p.segs)];
  const step = pt.map((q, n) => ({ x: q[0] - ps[n][0], y: q[1] - ps[n][1] }));
  moved.push({ ...top.p, segs: move(top.p.segs, (x, y, n) => [x + e * step[n].x, y + e * step[n].y + D]) });
  return { pieces: moved, dx: 0, dy: D };
}

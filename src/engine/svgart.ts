/**
 * Turns library sign artwork into our own shapes, so that its symbols and words can be picked up.
 * Returns null for anything it cannot reproduce exactly (reused shapes, patterns, style sheets,
 * clipping), and such a picture is then shown whole.
 */
import type { Node } from './scene';

const UNSUPPORTED = /<(use|pattern|style|text|foreignObject|switch|image|linearGradient|radialGradient|mask)\b|clip-path|url\(#/;
const NAMED: Record<string, string> = { black: '#000000', white: '#FFFFFF', red: '#FF0000' };

interface Paint { fill: string; stroke: string; sw: number; rule?: 'evenodd'; hidden: boolean }

const attr = (attrs: string, name: string) => new RegExp(`(?:^|\\s)${name}="([^"]*)"`).exec(attrs)?.[1];

function paint(attrs: string, from: Paint): Paint | null {
  const style: Record<string, string> = {};
  for (const bit of (attr(attrs, 'style') ?? '').split(';')) {
    const at = bit.indexOf(':');
    if (at > 0) style[bit.slice(0, at).trim()] = bit.slice(at + 1).trim();
  }
  const get = (n: string) => style[n] ?? attr(attrs, n);
  // A see-through part cannot be reproduced by the flat shapes the exporters write.
  for (const n of ['opacity', 'fill-opacity']) { const v = get(n); if (v !== undefined && +v < 0.99 && get('fill') !== 'none') return null; }
  const colour = (v: string | undefined, or: string) => (v === undefined || v === 'inherit' ? or : v === 'none' ? '' : NAMED[v] ?? v);
  return {
    fill: colour(get('fill'), from.fill),
    stroke: +(get('stroke-opacity') ?? 1) === 0 ? '' : colour(get('stroke'), from.stroke),
    sw: get('stroke-width') === undefined ? from.sw : parseFloat(get('stroke-width')!),
    rule: get('fill-rule') === 'evenodd' ? 'evenodd' : get('fill-rule') === 'nonzero' ? undefined : from.rule,
    hidden: from.hidden || get('display') === 'none' || get('visibility') === 'hidden',
  };
}

const n = (attrs: string, name: string, or = 0) => parseFloat(attr(attrs, name) ?? '') || or;

function outline(tag: string, attrs: string): string {
  if (tag === 'path') return attr(attrs, 'd') ?? '';
  if (tag === 'rect') {
    const x = n(attrs, 'x'), y = n(attrs, 'y'), w = n(attrs, 'width'), h = n(attrs, 'height');
    const rx = Math.min(n(attrs, 'rx', n(attrs, 'ry')), w / 2), ry = Math.min(n(attrs, 'ry', rx), h / 2);
    if (!w || !h) return '';
    if (!rx || !ry) return `M${x} ${y}h${w}v${h}h${-w}Z`;
    return `M${x + rx} ${y}h${w - 2 * rx}a${rx} ${ry} 0 0 1 ${rx} ${ry}v${h - 2 * ry}a${rx} ${ry} 0 0 1 ${-rx} ${ry}h${2 * rx - w}a${rx} ${ry} 0 0 1 ${-rx} ${-ry}v${2 * ry - h}a${rx} ${ry} 0 0 1 ${rx} ${-ry}Z`;
  }
  if (tag === 'circle' || tag === 'ellipse') {
    const cx = n(attrs, 'cx'), cy = n(attrs, 'cy'), rx = n(attrs, 'r', n(attrs, 'rx')), ry = n(attrs, 'r', n(attrs, 'ry'));
    return rx && ry ? `M${cx - rx} ${cy}a${rx} ${ry} 0 1 0 ${2 * rx} 0a${rx} ${ry} 0 1 0 ${-2 * rx} 0Z` : '';
  }
  const points = (attr(attrs, 'points') ?? '').trim().split(/[\s,]+/).map(Number);
  if (points.length < 4) return '';
  let d = `M${points[0]} ${points[1]}`;
  for (let i = 2; i + 1 < points.length; i += 2) d += `L${points[i]} ${points[i + 1]}`;
  return tag === 'polygon' ? `${d}Z` : d;
}

export function parseArt(svg: string): Node[] | null {
  if (UNSUPPORTED.test(svg)) return null;
  const top: Node[] = [];
  const stack: { nodes: Node[]; paint: Paint; skip: boolean }[] = [{ nodes: top, paint: { fill: '#000000', stroke: '', sw: 1, hidden: false }, skip: false }];
  const tags = /<(\/?)([A-Za-z][\w:-]*)((?:\s+[\w:-]+(?:\s*=\s*(?:"[^"]*"|'[^']*'))?)*)\s*(\/?)>/g;
  for (const [, close, tag, attrs, self] of svg.matchAll(tags)) {
    const here = stack[stack.length - 1];
    if (close) {
      if ((tag === 'g' || tag === 'defs' || tag === 'metadata') && stack.length > 1) stack.pop();
      continue;
    }
    if (tag === 'defs' || tag === 'metadata') { if (!self) stack.push({ nodes: [], paint: here.paint, skip: true }); continue; }
    if (here.skip && tag !== 'g') continue;
    const look = paint(attrs, here.paint);
    if (!look) return null;
    const tf = attr(attrs, 'transform');
    if (tag === 'svg') { here.paint = look; continue; }
    if (tag === 'g') {
      if (self) continue;
      const nodes: Node[] = [];
      if (!here.skip) here.nodes.push({ k: 'group', tf, nodes });
      stack.push({ nodes, paint: look, skip: here.skip });
      continue;
    }
    if (!/^(path|rect|circle|ellipse|polygon|polyline)$/.test(tag)) continue;
    const d = outline(tag, attrs);
    const stroked = !!look.stroke && look.sw > 0;
    if (!d || look.hidden || (!look.fill && !stroked)) continue;
    here.nodes.push({ k: 'path', d, fill: look.fill || 'none', tf, rule: look.rule, ...(stroked ? { stroke: look.stroke, sw: look.sw } : {}) });
  }
  return top;
}

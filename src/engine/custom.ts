/**
 * Signs in other scripts. Neither standard prescribes them, so they borrow the UK geometry:
 * stroke widths, a 1.5 sw border, 2.5 sw sides and top, 1.5 sw bottom and 3 sw between languages.
 * Every script is scaled so that its capital height matches Transport's 5.6 sw.
 */
import { UK, US } from './colors';
import { run, type FontId } from './fonts';
import { rrect, num } from './geom';
import { path, part, type Node, type Scene, type Box } from './scene';
import { shaped, hasShapingFont } from './shaped';
import { segments } from './uk-text';
import type { CustomDoc, CustomLine } from './model';

export const CUSTOM_SCHEMES: Record<string, { label: string; bg: string; fg: string; border: string }> = {
  'uk-motorway': { label: 'UK motorway (blue)', bg: UK.blue.hex, fg: UK.white.hex, border: UK.white.hex },
  'uk-primary': { label: 'UK primary route (green)', bg: UK.green.hex, fg: UK.white.hex, border: UK.white.hex },
  'uk-local': { label: 'UK local (white)', bg: UK.white.hex, fg: UK.black.hex, border: UK.black.hex },
  'uk-tourist': { label: 'UK tourist (brown)', bg: UK.brown.hex, fg: UK.white.hex, border: UK.white.hex },
  'uk-temporary': { label: 'UK temporary (yellow)', bg: UK.yellow.hex, fg: UK.black.hex, border: UK.black.hex },
  'us-guide': { label: 'US guide (green)', bg: US.green.hex, fg: US.white.hex, border: US.white.hex },
  'us-services': { label: 'US services (blue)', bg: US.blue.hex, fg: US.white.hex, border: US.white.hex },
  'us-regulatory': { label: 'US regulatory (white)', bg: US.white.hex, fg: US.black.hex, border: US.black.hex },
  'us-warning': { label: 'US warning (yellow)', bg: US.yellow.hex, fg: US.black.hex, border: US.black.hex },
};

const RTL = /[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFF]/;
export const isTransport = (key: string) => key === 'transport-medium' || key === 'transport-heavy';

interface Set_ { w: number; ascent: number; descent: number; rtl: boolean; draw: (x: number, baseline: number) => Node[] }

function setLine(l: CustomLine, fill: string, missing: Set<string>): Set_ | null {
  const k = l.size;
  if (isTransport(l.font)) {
    const parts = segments(l.text).map((s) => ({ gap: s.gap * k, r: run(l.font as FontId, s.t, k / 100, fill) }));
    parts.forEach((p) => p.r.missing.forEach((c) => missing.add(c)));
    return {
      w: parts.reduce((a, p) => a + p.gap + p.r.w, 0), ascent: 6 * k, descent: 2 * k, rtl: false,
      draw: (x, baseline) => { let cx = x; return parts.map((p) => { cx += p.gap; const n = p.r.draw(cx, baseline); cx += p.r.w; return n; }); },
    };
  }
  const s = shaped(l.font, l.text, 5.6 * k, fill);
  if (!s) return null;
  s.missing.forEach((c) => missing.add(c));
  // Tall scripts grow the line rather than being squeezed into the 8 sw tile.
  return {
    w: s.w, ascent: Math.max(6 * k, s.ascent + 0.4), descent: Math.max(2 * k, s.descent + 0.4), rtl: RTL.test(l.text),
    draw: (x, baseline) => [s.draw(x, baseline)],
  };
}

export function layoutCustom(d: CustomDoc): Scene & { missing: string[] } {
  const sw = d.xh / 4;
  const c = CUSTOM_SCHEMES[d.scheme] ?? CUSTOM_SCHEMES['uk-motorway'];
  const missing = new Set<string>();
  const waiting = new Set<string>();
  const lines = d.lines.filter((l) => l.text.trim()).map((l) => {
    if (!isTransport(l.font) && !hasShapingFont(l.font)) waiting.add(l.font);
    return { l, set: setLine(l, c.fg, missing) };
  }).filter((r): r is { l: CustomLine; set: Set_ } => !!r.set);
  const b = 1.5, side = 2.5;
  const gap = (i: number) => (i && lines[i].l.lang !== lines[i - 1].l.lang ? 3 : 0);
  const inner = Math.max(8, ...lines.map((r) => r.set.w));
  const W = inner + 2 * (b + side);
  const H = Math.max(8, lines.reduce((a, r, i) => a + r.set.ascent + r.set.descent + gap(i), 0)) + 2 * b + 2.5 + 1.5;
  const nodes: Node[] = [path(rrect(0, 0, W, H, 2 * b), c.border), path(rrect(b, b, W - 2 * b, H - 2 * b, b), c.bg)];
  const tiles: Box[] = [];
  let y = b + 2.5;
  lines.forEach((r, i) => {
    y += gap(i);
    const x = d.align === 'centre' ? (W - r.set.w) / 2 : r.set.rtl ? W - b - side - r.set.w : b + side;
    const id = `lines.${d.lines.indexOf(r.l)}`;
    nodes.push(part(id, r.set.draw(x, y + r.set.ascent)));
    tiles.push({ x, y, w: r.set.w, h: r.set.ascent + r.set.descent, field: id, prop: 'text', str: r.l.text });
    y += r.set.ascent + r.set.descent;
  });
  return {
    w: W, h: H, unitMm: sw, unit: 'sw', nodes, tiles, missing: [...missing],
    issues: waiting.size ? [{ level: 'warn', title: 'Font still loading', detail: 'Lines appear as soon as their font has loaded.' }] : [],
    specs: [
      ['Width', `${Math.round(W * sw)} mm`],
      ['Height', `${Math.round(H * sw)} mm`],
      ['Area', `${((W * H * sw * sw) / 1e6).toFixed(2)} m²`],
      ['Body x-height', `${d.xh} mm`],
      ['Capital height', `${num(d.xh * 1.4)} mm`],
      ['Stroke width (sw)', `${num(sw)} mm`],
      ['Background', c.bg],
      ['Legend', c.fg],
    ],
  };
}

import { num } from './geom';

export type Node =
  | { k: 'path'; d: string; fill: string; tf?: string; stroke?: string; sw?: number; rule?: 'evenodd'; under?: boolean; miter?: boolean }
  /** A library picture that cannot be taken apart, drawn whole. */
  | { k: 'raw'; svg: string; tf?: string }
  /** A picture the user added, drawn at x, y, w by h. */
  | { k: 'image'; href: string; x: number; y: number; w: number; h: number }
  /** `id` names a part of the sign that can be picked up; `ink` marks lettering, which can be given a stroke. */
  | { k: 'group'; tf?: string; nodes: Node[]; id?: string; ink?: boolean; pivot?: [number, number] }
  | { k: 'text'; x: number; y: number; size: number; text: string; fill: string; family: string; anchor: 'start' | 'middle' | 'end'; dir: 'ltr' | 'rtl'; weight: number };

export interface Box {
  x: number; y: number; w: number; h: number; tag?: string;
  /** The part of the sign this drawing belongs to, so it can be clicked to change it. */
  field?: string;
  /** Which of that part's words this line of lettering shows, and the words as drawn. */
  prop?: string;
  str?: string;
}
/** Something on a free design that can be picked up: its centre, size and turn. */
export interface Handle { id: string; x: number; y: number; w: number; h: number; rot: number }
export type Level = 'fail' | 'warn' | 'pass' | 'info';
export interface Issue { level: Level; title: string; detail: string; ref?: string }

export interface Scene {
  /** Size in design units (UK: stroke widths, US: inches). */
  w: number;
  h: number;
  /** Millimetres per design unit. */
  unitMm: number;
  unit: 'sw' | 'in' | 'mm';
  nodes: Node[];
  /** Lettering tiles, for the overlay and the overlap check. */
  tiles: Box[];
  /** Parts that can be clicked but are not lettering, such as shields and arrows. */
  picks?: Box[];
  handles?: Handle[];
  specs: [string, string][];
  issues: Issue[];
}

export const path = (d: string, fill: string, tf?: string): Node => ({ k: 'path', d, fill, tf });
export const group = (tf: string, nodes: Node[]): Node => ({ k: 'group', tf, nodes });
export const part = (id: string, nodes: Node[], pivot?: [number, number]): Node => ({ k: 'group', id, nodes, pivot });
export const move = (x: number, y: number, nodes: Node[]) => group(`translate(${num(x)} ${num(y)})`, nodes);

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function nodeToSvg(n: Node, named = false): string {
  if (n.k === 'path') {
    return `<path d="${n.d}" fill="${n.fill}"${n.rule ? ` fill-rule="${n.rule}"` : ''}` +
      `${n.stroke ? ` stroke="${n.stroke}" stroke-width="${+(n.sw ?? 0).toFixed(5)}"${n.under ? ` stroke-linejoin="${n.miter ? 'miter" stroke-miterlimit="4' : 'round'}" paint-order="stroke"` : ''}` : ''}${n.tf ? ` transform="${n.tf}"` : ''}/>`;
  }
  if (n.k === 'group') return `<g${named && n.id ? ` data-part="${esc(n.id)}"` : ''}${n.tf ? ` transform="${n.tf}"` : ''}>${n.nodes.map((c) => nodeToSvg(c, named)).join('')}</g>`;
  if (n.k === 'image') return `<image href="${esc(n.href)}" x="${num(n.x)}" y="${num(n.y)}" width="${num(n.w)}" height="${num(n.h)}" preserveAspectRatio="none"/>`;
  if (n.k === 'raw') return `<g${n.tf ? ` transform="${n.tf}"` : ''}>${n.svg}</g>`;
  return `<text x="${num(n.x)}" y="${num(n.y)}" font-size="${num(n.size)}" font-weight="${n.weight}" fill="${n.fill}" font-family="${esc(n.family)}" text-anchor="${n.anchor}" direction="${n.dir}">${esc(n.text)}</text>`;
}

export function sceneToSvg(s: Scene, opts: { physical?: boolean; extraCss?: string; named?: boolean } = {}): string {
  const size = opts.physical
    ? s.unit === 'in' ? ` width="${num(s.w)}in" height="${num(s.h)}in"` : ` width="${num(s.w * s.unitMm)}mm" height="${num(s.h * s.unitMm)}mm"`
    : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${num(s.w)} ${num(s.h)}"${size}>` +
    `${opts.extraCss ? `<style>${opts.extraCss}</style>` : ''}${s.nodes.map((n) => nodeToSvg(n, opts.named)).join('')}</svg>`;
}

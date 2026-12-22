/** One entry point for every kind of sign. */
import { permit } from './backgrounds';
import { layoutCustom } from './custom';
import { layoutFree, placeItem } from './free';
import { withParts, type Part } from './parts';
import { layoutOfficial } from './official';
import { layoutPicture } from './picture';
import type { Doc } from './model';
import { plainUs } from './own';
import { xHeightFor } from '../lint/audit';
import { group, type Box, type Node, type Scene } from './scene';
import { num } from './geom';
import { stretchBoard } from './grow';
import { layoutUk } from './uk';
import { typesetDeep } from './text';
import { layoutUs, type UsFacts } from './us';

export type Built = Scene & { missing: string[]; facts?: UsFacts; parts: Part[] };

/**
 * The sign as it will be drawn. Under the strict lock the background, letter height and road numbers
 * are kept to what Schedule 12 allows; an x-height of 0 takes Appendix E's figure for the speed.
 */
export function resolve(doc: Doc, strict: boolean): Doc {
  const uk = strict ? permit(doc.uk) : doc.uk;
  return { ...doc, uk: uk.xh ? uk : { ...uk, xh: xHeightFor(uk)?.want ?? 100 } };
}

/** The sign, with the user's own changes on top of what the standard draws. */
export function build(chosen: Doc, strict: boolean): Built {
  const doc = resolve(typesetDeep(chosen), strict);
  const base = grown(doc, layout(doc, strict));
  const added = (doc.edits?.added ?? []).map(placeItem);
  return withParts({
    ...base,
    nodes: [...base.nodes, ...added.map((a) => a.node)],
    tiles: [...base.tiles, ...added.flatMap((a) => a.tiles)],
    missing: [...new Set([...base.missing, ...added.flatMap((a) => a.missing)])],
  }, doc.edits);
}

/**
 * A library drawing grows by stretching its own board; where it has none, the page simply grows round it.
 * Built UK signs make room for themselves in `layoutUk`.
 */
function grown(doc: Doc, base: Omit<Built, 'parts'>): Omit<Built, 'parts'> {
  const p = doc.edits?.pad;
  const type = doc.country === 'uk' ? doc.uk.type : doc.us.type;
  const drawn = doc.country === 'uk' && (!!doc.picture || type === 'official');
  if (!p || !drawn || (!p.l && !p.t && !p.r && !p.b)) return base;
  const sh = (b: Box): Box => ({ ...b, x: b.x + p.l, y: b.y + p.t });
  return {
    ...base, w: base.w + p.l + p.r, h: base.h + p.t + p.b,
    nodes: [group(`translate(${num(p.l)} ${num(p.t)})`, stretchBoard(base.nodes, p) ?? base.nodes)],
    tiles: base.tiles.map(sh), ...(base.picks ? { picks: base.picks.map(sh) } : {}),
    ...(base.handles ? { handles: base.handles.map((h) => ({ ...h, x: h.x + p.l, y: h.y + p.t })) } : {}),
  };
}

/** Under the strict lock every override is ignored, so the drawing follows the standard. */
function layout(doc: Doc, strict: boolean): Omit<Built, 'parts'> {
  if (doc.picture) return layoutPicture(doc.picture, doc.country === 'uk' ? 'mm' : 'in');
  const type = doc.country === 'uk' ? doc.uk.type : doc.us.type;
  if (type === 'free') return layoutFree(doc.free);
  if (type === 'custom') return layoutCustom(doc.custom);
  if (doc.country === 'uk' && type === 'official') return layoutOfficial(doc.uk, strict);
  if (doc.country === 'uk') return layoutUk(strict ? { ...doc.uk, override: {} } : doc.uk, doc.edits?.pad);
  return layoutUs(strict ? plainUs(doc.us) : doc.us);
}

export const SIGN_TYPES = {
  uk: [
    ['official', 'Official sign (all diagrams)'], ['roundabout', 'Roundabout map'], ['junction', 'Junction map'], ['stack', 'Stack (arrows)'], ['flag', 'Flag direction sign'],
    ['confirm', 'Route confirmatory'], ['motorway', 'Motorway junction'], ['lanes', 'Lane drop and lane signs'], ['plate', 'Text plate'], ['custom', 'Other script'], ['free', 'Your own design (no rules)'],
  ],
  us: [
    ['guide', 'Freeway guide sign'], ['conventional', 'Destination sign'], ['street', 'Street name'], ['marker', 'Route marker'],
    ['speed', 'Speed limit'], ['regulatory', 'Regulatory word sign'], ['warning', 'Warning diamond'], ['custom', 'Other script'], ['free', 'Your own design (no rules)'],
  ],
} as const;

export const typeLabel = (doc: Doc) => {
  const type = doc.country === 'uk' ? doc.uk.type : doc.us.type;
  return SIGN_TYPES[doc.country].find(([v]) => v === type)?.[1] ?? type;
};

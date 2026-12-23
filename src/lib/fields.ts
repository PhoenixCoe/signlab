/**
 * What the side panel shows: the settings of the thing picked up, or of the whole sign, and what
 * typing in them changes.
 */
import { UK, US, UK_SCHEMES, type UkStatus } from '@/engine/colors';
import { RULES, armStatuses, roadLabel, signStatuses } from '@/engine/backgrounds';
import { arm, noEdits, roadOf, type Arm, type Doc, type Edits, type FreeItem, type LaneGroup, type OfficialDoc, type UkDoc, type UsDoc } from '@/engine/model';
import { SIGN_TYPES, type Built } from '@/engine/layout';
import { ARROW_STYLES, arrowsFor } from '@/engine/glyphs';
import { SYMBOL_LIST } from '@/engine/symbols';
import { align, canGrow, fitToContents } from './actions';
import { fitBoard, framesOf, reparent } from './frames';
import { LANE_DISTANCES } from '@/engine/uk-lanes';
import { CUSTOM_SCHEMES } from '@/engine/custom';
import { SPEED_SIZES } from '@/engine/us';
import { CHEVRON, chevronCount } from '@/engine/chevrons';
import { LANE_JOIN, laneCount as joinLanes } from '@/engine/lane-join';
import { byCode, bySize, OFFICIAL, officialById, officialFor, permittedPlates, PLATE_HEIGHTS, plateXh, signSize, plateText, wordsOf, blockText, defaultText } from '@/engine/official';
import { bodyOf } from '@/engine/grow';
import { CIRCLE, CLASSES_11, CLASSES_15, CLASSES_3, comboLabel, EXTRA, WARNING, warningLabel } from '@/engine/plates';
import { entryById } from '@/engine/picture';
import { isAlphabet, usFonts } from '@/engine/own';
import { guardFields, guarded, leaveStandard, lockStandard, unlockedUk } from './guard';
import { VARIANTS } from '@/engine/variants';
import { X_HEIGHTS, xHeightFor } from '@/lint/audit';
import type { LanguageSizes } from '@/engine/sizes';

export type Options = (readonly [string, string])[];
export type Field =
  | { t: 'text'; label: string; value: string; set: (d: Doc, v: string) => Doc; prop?: string; lines?: boolean; hint?: string }
  | { t: 'pick'; label: string; value: string; options: Options; set: (d: Doc, v: string) => Doc; font?: boolean; prop?: string }
  | { t: 'num'; label: string; value: number; set: (d: Doc, v: number) => Doc; min?: number; max?: number; step?: number; unit?: string; slider?: boolean }
  | { t: 'check'; label: string; value: boolean; set: (d: Doc, v: boolean) => Doc }
  | { t: 'colour'; label: string; value: string; options: Options; set: (d: Doc, v: string) => Doc }
  | { t: 'action'; label: string; run: (d: Doc) => Doc }
  | { t: 'note'; label: string };

export interface Panel { title: string; fields: Field[]; remove?: (d: Doc) => Doc }
export interface Row { key: string; small: string; name: string; remove?: (d: Doc) => Doc }
export interface SignPanel { title: string; fields: Field[]; rows: Row[]; rowsTitle?: string; add?: { label: string; run: (d: Doc) => [Doc, string] } }
export interface Ctx { built: Built; fonts: Options }

// ---------------------------------------------------------------- small helpers
const uk = (d: Doc, c: Partial<UkDoc>): Doc => ({ ...d, uk: { ...d.uk, ...c } });
const us = (d: Doc, c: Partial<UsDoc>): Doc => ({ ...d, us: { ...d.us, ...c } });
export const editsOf = (d: Doc): Edits => ({ ...noEdits(), ...d.edits });
export const withEdits = (d: Doc, c: Partial<Edits>): Doc => ({ ...d, edits: { ...editsOf(d), ...c } });
const at = <T,>(list: T[], i: number, c: Partial<T>): T[] => list.map((v, j) => (j === i ? { ...v, ...c } : v));
const without = <T,>(list: T[], i: number) => list.filter((_, j) => j !== i);
const lines = (s: string) => s.split('\n').filter((l) => l.trim());

export const typeOf = (d: Doc) => (d.country === 'uk' ? d.uk.type : d.us.type);
export const isFreeDoc = (d: Doc) => !d.picture && typeOf(d) === 'free';
export const standardName = (d: Doc) => (d.country === 'uk' ? 'TSRGD' : 'the MUTCD');

/** A length in sign units as the panel shows it: millimetres in the UK, inches in the US. */
export const shown = (built: Built, v: number) => (built.unit === 'in' ? Math.round(v * 100) / 100 : Math.round(v * built.unitMm));
export const fromShown = (built: Built, v: number) => (built.unit === 'in' ? v : v / built.unitMm);
export const unitOf = (built: Built) => (built.unit === 'in' ? 'in' : 'mm');

/** Whether anything uses a choice the strict lock would take off again: a lettering or colour of its own. */
export function usesOwn(d: Doc): boolean {
  if (d.country === 'us') return usFonts(d.us).length > 0 || Object.values(d.us.override).some((v) => v !== undefined);
  const u = d.uk;
  const arms: (Arm | undefined)[] = [...u.rows, ...u.exits, u.junction.left, u.junction.ahead, u.junction.right, u.flag, u.motorway.arm, u.lanes.exit, u.lanes.ahead];
  return arms.some((a) => !!a?.font) || !!u.plate.font || u.confirm.dests.some((v) => !!v.font) || !!u.official.font || !!u.official.own.trim()
    || Object.keys(u.official.words ?? {}).some((i) => wordsOf(officialFor(u.official).id)[+i]?.ph === undefined)
    || Object.keys(u.official.align ?? {}).some((i) => wordsOf(officialFor(u.official).id)[+i]?.ph === undefined) || Object.values(u.fonts ?? {}).some(Boolean) || Object.values(u.override).some((v) => v !== undefined);
}

// ---------------------------------------------------------------- added and free items
export function findItem(d: Doc, id: string): FreeItem | undefined {
  return editsOf(d).added.find((v) => v.id === id) ?? (isFreeDoc(d) ? d.free.items.find((v) => v.id === id) : undefined);
}
export function setItem(d: Doc, id: string, c: Partial<FreeItem>): Doc {
  const e = editsOf(d);
  if (e.added.some((v) => v.id === id)) return withEdits(d, { added: e.added.map((v) => (v.id === id ? { ...v, ...c } : v)) });
  return { ...d, free: { ...d.free, items: d.free.items.map((v) => (v.id === id ? { ...v, ...c } : v)) } };
}

/** Moves a part by sign units. Things the user added simply move; what the standard placed is remembered as moved. */
export function moveBy(d: Doc, key: string, dx: number, dy: number): Doc {
  if (!dx && !dy) return d;
  const tidy = (v: number) => Math.round(v * 1000) / 1000;
  const item = findItem(d, key);
  if (item) {
    const now = setItem(d, key, { x: tidy(item.x + dx), y: tidy(item.y + dy) });
    // What is on a board goes with it.
    return item.kind === 'frame' ? d.free.items.filter((v) => v.parent === key).reduce((n, v) => setItem(n, v.id, { x: tidy(v.x + dx), y: tidy(v.y + dy) }), now) : now;
  }
  const moves = { ...editsOf(d).moves };
  const [x, y] = moves[key] ?? [0, 0];
  const next: [number, number] = [tidy(x + dx), tidy(y + dy)];
  if (next[0] || next[1]) moves[key] = next; else delete moves[key];
  return withEdits(d, { moves });
}

/** When an entry leaves a list, the changes made to later entries follow them down. */
function shiftKeys(d: Doc, prefixes: string[], removed: number): Doc {
  const rename = (key: string): string | null => {
    for (const p of prefixes) {
      if (!key.startsWith(`${p}.`)) continue;
      const i = Number(key.slice(p.length + 1));
      if (!Number.isInteger(i)) continue;
      return i === removed ? null : `${p}.${i > removed ? i - 1 : i}`;
    }
    return key;
  };
  const e = editsOf(d);
  const map = <T,>(o: Record<string, T>) => Object.fromEntries(Object.entries(o).flatMap(([k, v]) => { const n = rename(k); return n ? [[n, v]] : []; }));
  const keys = (list: string[]) => list.flatMap((k) => rename(k) ?? []);
  return withEdits(d, {
    moves: map(e.moves), stroke: map(e.stroke), hidden: keys(e.hidden),
    ...(e.scale ? { scale: map(e.scale) } : {}), ...(e.order ? { order: keys(e.order) } : {}), ...(e.locked ? { locked: keys(e.locked) } : {}),
    ...(e.groups ? { groups: e.groups.map(keys).filter((g) => g.length > 1) } : {}),
    ...(e.names ? { names: map(e.names) } : {}),
  });
}

/** Takes away a list entry, or hides a piece that is part of the standard drawing. */
export function removePart(d: Doc, key: string): Doc {
  const e = editsOf(d);
  if (e.added.some((v) => v.id === key)) return withEdits(d, { added: e.added.filter((v) => v.id !== key) });
  if (isFreeDoc(d) && d.free.items.some((v) => v.id === key)) return { ...d, free: { ...d.free, items: d.free.items.filter((v) => v.id !== key && v.parent !== key) } };
  const m = /^(.*)\.(\d+)$/.exec(key);
  const [group, i] = m ? [m[1], Number(m[2])] : [key, -1];
  const type = typeOf(d);
  if (d.country === 'uk' && !d.picture) {
    const u = d.uk;
    if ((group === 'exits' || group === 'arm.exits') && u.exits.length > 1) return shiftKeys(uk(d, { exits: without(u.exits, i) }), ['exits', 'arm.exits'], i);
    if (group === 'rows' && u.rows.length > 1) return shiftKeys(uk(d, { rows: without(u.rows, i) }), ['rows', 'arrow.rows'], i);
    if (group === 'confirm.dests' && u.confirm.dests.length > 1) return shiftKeys(uk(d, { confirm: { ...u.confirm, dests: without(u.confirm.dests, i) } }), ['confirm.dests'], i);
    if (group === 'extra') return shiftKeys(uk(d, { official: { ...u.official, extra: without(u.official.extra, i) } }), ['extra'], i);
    if (key === 'official.plate') return uk(d, { official: { ...u.official, plate: -1, circle: '', own: '' } });
  }
  if (d.country === 'us' && !d.picture) {
    const s = d.us;
    if (group === 'shields' && s.shields.length > 1) return shiftKeys(us(d, { shields: without(s.shields, i) }), ['shields'], i);
    if (group === 'dests' && type === 'guide' && lines(s.dests).length > 1) return shiftKeys(us(d, { dests: without(lines(s.dests), i).join('\n') }), ['dests'], i);
    if (group === 'lines' && type === 'conventional' && s.lines.length > 1) return shiftKeys(us(d, { lines: without(s.lines, i) }), ['lines', 'arrow.lines'], i);
    if (key === 'exit') return us(d, { exit: { ...s.exit, on: false } });
    if (key === 'distance' || key === 'arrow.bottom' || key === 'bottom') return us(d, { bottom: 'none' });
  }
  if (type === 'custom' && group === 'lines' && d.custom.lines.length > 1) return shiftKeys({ ...d, custom: { ...d.custom, lines: without(d.custom.lines, i) } }, ['lines'], i);
  return e.hidden.includes(key) ? d : withEdits(d, { hidden: [...e.hidden, key] });
}

// ---------------------------------------------------------------- names of things
const ITEM_NAMES: Record<FreeItem['kind'], string> = { text: 'Text', arrow: 'Arrow', symbol: 'Symbol', shape: 'Shape', sign: 'Sign', copy: 'Copy', image: 'Picture', frame: 'Board' };
const SYMBOL_NAMES: Options = SYMBOL_LIST.map((v) => [v.id, v.label]);
const SHAPE_NAMES: Options = [['rect', 'Rectangle'], ['ellipse', 'Circle'], ['triangle', 'Triangle'], ['diamond', 'Diamond'], ['octagon', 'Octagon'], ['arrow', 'Block arrow']];
function itemName(item: FreeItem): string {
  const from = (list: Options, v: string | undefined) => list.find(([id]) => id === v)?.[1] ?? '';
  if (item.kind === 'text') return item.text.split(/[\n|]/)[0]?.trim() ?? '';
  if (item.kind === 'arrow') return from(ARROW_STYLES, item.glyph ?? 'ahead');
  if (item.kind === 'symbol') return from(SYMBOL_NAMES, item.glyph ?? 'lorry');
  if (item.kind === 'shape') return from(SHAPE_NAMES, item.shape);
  return entryById(item.sign)?.[4] ?? officialById(item.sign)?.name ?? '';
}
const first = (s: string) => s.split(/[\n|]/)[0]?.trim() ?? '';

/** What a part is called in the panel, the layer list and the rule check. */
export function partName(d: Doc, key: string, built?: Built): { kind: string; name: string } {
  const own = editsOf(d).names?.[key];
  if (own) return { kind: partKind(d, key), name: own };
  const auto = autoName(d, key);
  // A piece of a drawing is named by what it looks like: its colours, and where it sits.
  const part = built && key.startsWith('art.') ? built.parts.find((p) => p.key === key) : undefined;
  if (built && key.startsWith('words.')) {
    const said = built.tiles.filter((t) => t.field === key).map((t) => t.str ?? '').join(' ').replace(/\s+/g, ' ').trim();
    return { kind: 'Words', name: said.length > 28 ? `${said.slice(0, 27)}…` : said };
  }
  return part ? { ...auto, name: describePiece(part, built!) } : auto;
}

function describePiece(part: Built['parts'][number], built: Built): string {
  const names = [...new Set((part.colours ?? []).map((h) => SWATCHES.find(([hex]) => hex.toLowerCase() === h.toLowerCase())?.[1]).filter((n): n is string => !!n))];
  const colour = names.length ? names.slice(0, 2).join(' and ') : 'Plain';
  const { x, y, w, h } = part.box;
  if (w * h > built.w * built.h * 0.55) return `${colour} area`;
  const cx = (x + w / 2) / built.w, cy = (y + h / 2) / built.h;
  const across = cx < 1 / 3 ? 'left' : cx > 2 / 3 ? 'right' : '', down = cy < 1 / 3 ? 'top' : cy > 2 / 3 ? 'bottom' : '';
  const where = [down, across].filter(Boolean).join(' ') || 'middle';
  return `${colour} shape, ${where}`;
}
const partKind = (d: Doc, key: string) => autoName(d, key).kind;
function autoName(d: Doc, key: string): { kind: string; name: string } {
  const item = findItem(d, key);
  if (item?.kind === 'frame') return { kind: 'Sign board', name: `Board ${(isFreeDoc(d) ? d.free.items.filter((v) => v.kind === 'frame').findIndex((v) => v.id === item.id) : 0) + 1}` };
  if (item) return { kind: ITEM_NAMES[item.kind], name: itemName(item) };
  const m = /^(.*)\.(\d+)$/.exec(key);
  const [group, i] = m ? [m[1], Number(m[2])] : [key, -1];
  const u = d.uk, s = d.us;
  const is = (kind: string, name = '') => ({ kind, name: name.trim() });
  if (group === 'art') return is('Piece of the sign', `${i + 1}`);
  if (typeOf(d) === 'custom') return is('Line', d.custom.lines[i]?.text);
  if (d.country === 'us') {
    if (group === 'shields') return is('Route shield', s.shields[i]?.number);
    if (group === 'dests') return is('Destination', lines(s.dests)[i]);
    if (group === 'lines') return is('Destination', s.lines[i]?.name);
    if (group === 'arrow.lines') return is('Arrow', s.lines[i]?.name);
  } else {
    if (group === 'rows') return is('Destination', first(u.rows[i]?.names ?? ''));
    if (group === 'arrow.rows') return is('Arrow', first(u.rows[i]?.names ?? ''));
    if (group === 'exits') return is('Destination', first(u.exits[i]?.names ?? ''));
    if (group === 'arm.exits') return is('Exit road', first(u.exits[i]?.names ?? ''));
    if (group === 'junction') return is('Destination', '');
    if (group === 'confirm.dests') return is('Place', u.confirm.dests[i]?.name);
    if (group === 'extra') return is('Second plate', u.official.extra[i]);
    if (group.startsWith('arrow.lanes')) return is('Lane arrow');
  }
  if (key === 'junction.left' || key === 'junction.ahead' || key === 'junction.right') {
    const side = key.slice(9) as 'left' | 'ahead' | 'right';
    return is('Destination', first(u.junction[side].names));
  }
  if (key === 'lanes.exit' || key === 'lanes.ahead') return is('Destination', first(u.lanes[key.slice(6) as 'exit' | 'ahead'].names));
  const fixed: Record<string, string> = {
    junctionName: 'Junction name', map: typeOf(d) === 'motorway' ? 'Arrow' : 'Map', ring: 'Roundabout ring', stem: 'Road you are on', flag: 'Destination',
    'arrow.flag': 'Arrow', 'flag.distance': 'Distance', 'confirm.route': 'This road', 'motorway.arm': 'Destination', 'motorway.junction': 'Junction number',
    'motorway.distance': 'Distance', plate: 'Message', marking: 'Chevrons', lines: 'Lane lines', 'bar.exit': 'Lane bar', 'bar.ahead': 'Lane bar',
    'lanes.junction': 'Junction number', 'lanes.distance': 'Distance', 'official.plate': 'Plate', distance: 'Distance', 'arrow.bottom': 'Arrow',
    bottom: 'Bottom panel', exit: 'Exit plaque', street: 'Street name', 'marker.dir': 'Direction', marker: 'Route marker', 'arrow.marker': 'Arrow',
    speed: 'Speed limit', word: 'Words',
  };
  return is(fixed[key] ?? 'Part');
}

// ---------------------------------------------------------------- shared fields
const WHERE: Record<string, string> = { '-90': 'Left', '-45': 'Half left', '0': 'Ahead', '45': 'Half right', '90': 'Right' };
const ANGLES: Options = Object.entries(WHERE).sort((a, b) => +a[0] - +b[0]);
const sides = (bearing: number) => (bearing <= -60 ? 'Left' : bearing >= 60 ? 'Right' : bearing === 0 ? 'Ahead' : bearing < 0 ? 'Half left' : 'Half right');
const APPROACH: Options = (['motorway', 'primary', 'nonprimary', 'local'] as UkStatus[]).map((k) => [k, roadLabel(k)] as const);
const FONT_NAMES: Record<string, string> = { 'transport-medium': 'Transport Medium', 'transport-heavy': 'Transport Heavy' };

const fontPick = (ctx: Ctx, standard: string, value: string | undefined, set: (d: Doc, v: string | undefined) => Doc): Field =>
  ({ t: 'pick', label: 'Font', value: value ?? '', font: true, options: [['', standard], ...ctx.fonts.filter(([k]) => FONT_NAMES[k] !== standard)], set: (d, v) => set(d, v || undefined) });

const secondLabel = (u: UkDoc) => (u.lang === 'cy' ? 'Welsh name' : u.lang === 'gd' ? 'Gaelic name' : u.lang === 'other' ? u.second.label || 'Second name' : 'Welsh or second name');
/** Writing a second name on an English sign makes it a Welsh one, which TSRGD provides for. */
const secondSet = (d: Doc, v: string): Doc => (d.uk.lang === 'en' && v ? uk(d, { lang: 'cy' }) : d);

/** The settings of one destination. */
function armFields(ctx: Ctx, d: Doc, a: Arm, set: (d: Doc, c: Partial<Arm>) => Doc, many: boolean, extra: Field[] = []): Field[] {
  const u = d.uk, sign = roadOf(u);
  const own: UkStatus = armStatuses(sign).includes(a.status) ? a.status : sign;
  const roads = armStatuses(sign);
  const numbered = RULES[own].routes;
  const cycle = own === 'cycle';
  const out: Field[] = [
    { t: 'text', label: many || a.names.includes('\n') ? 'Place names' : 'Place name', value: a.names, prop: 'names', lines: many || a.names.includes('\n'), set: (d, names) => set(d, { names }) },
    fontPick(ctx, FONT_NAMES[UK_SCHEMES[own].font], a.font, (d, font) => set(d, { font })),
  ];
  if (numbered) out.push({ t: 'text', label: cycle ? 'Cycle route number' : 'Road number', value: a.route, prop: 'route', set: (d, route) => set(d, { route }) });
  out.push({ t: 'text', label: secondLabel(u), value: u.lang === 'en' ? '' : a.alt, prop: 'alt', hint: 'Optional', lines: many, set: (d, alt) => set(secondSet(d, alt), { alt }) });
  out.push(...extra);
  if (roads.length > 1) out.push({ t: 'pick', label: 'Road type', value: own, options: roads.map((k) => [k, roadLabel(k)] as const), set: (d, v) => set(d, { status: v as UkStatus }) });
  if (numbered && cycle) out.push({ t: 'pick', label: 'Network', value: a.network ?? 'national', options: [['national', 'National'], ['regional', 'Regional']], set: (d, v) => set(d, { network: v as Arm['network'] }) });
  if (numbered && a.route.trim()) out.push({ t: 'check', label: 'Number in brackets', value: a.bracket, set: (d, bracket) => set(d, { bracket }) });
  return out;
}

/** Across and Down, and the thickness of any lettering. */
function placeFields(ctx: Ctx, d: Doc, key: string): Field[] {
  const part = ctx.built.parts.find((p) => p.key === key);
  if (!part) return [];
  const unit = unitOf(ctx.built);
  const move = (axis: 'x' | 'y') => (d: Doc, v: number) => {
    const by = fromShown(ctx.built, v) - part.box[axis];
    return Math.abs(by) < 1e-3 ? d : moveBy(d, key, axis === 'x' ? by : 0, axis === 'y' ? by : 0);
  };
  const { x, y, w, h } = part.box, W = ctx.built.w, H = ctx.built.h, near = (a: number, b: number) => Math.abs(a - b) < Math.max(W, H) * 0.002;
  const across = near(x, 0) ? 'left' : near(x + w, W) ? 'right' : near(x + w / 2, W / 2) ? 'centre' : 'custom';
  const down = near(y, 0) ? 'top' : near(y + h, H) ? 'bottom' : near(y + h / 2, H / 2) ? 'middle' : 'custom';
  const out: Field[] = [
    { t: 'pick', label: 'Across the sign', value: across, options: [['left', 'Left edge'], ['centre', 'Centre'], ['right', 'Right edge'], ['custom', 'Custom (set below)']], set: (d, v) => (v === 'custom' ? d : align(d, ctx.built, [key], v as 'left' | 'centre' | 'right', 'sign')) },
    { t: 'pick', label: 'Down the sign', value: down, options: [['top', 'Top edge'], ['middle', 'Middle'], ['bottom', 'Bottom edge'], ['custom', 'Custom (set below)']], set: (d, v) => (v === 'custom' ? d : align(d, ctx.built, [key], v as 'top' | 'middle' | 'bottom', 'sign')) },
    { t: 'num', label: 'Across', value: shown(ctx.built, x), unit, set: move('x') },
    { t: 'num', label: 'Down', value: shown(ctx.built, y), unit, set: move('y') },
    { t: 'num', label: 'Space to the right edge', value: shown(ctx.built, W - x - w), unit, set: (d, v) => move('x')(d, shown(ctx.built, W - w) - v) },
    { t: 'num', label: 'Space to the bottom edge', value: shown(ctx.built, H - y - h), unit, set: (d, v) => move('y')(d, shown(ctx.built, H - h) - v) },
  ];
  const lettered = ctx.built.tiles.filter((t) => t.field === key);
  if (!findItem(d, key) && (lettered.length || key.startsWith('art.'))) out.push(...strokeFields(ctx, d, key, lettered.length ? Math.min(...lettered.map((t) => t.h)) : part.box.h));
  return out;
}

/** The most a stroke may add round each letter, from the height of the line. */
// Any thicker than this and the letters run into each other.
const strokeMost = (ctx: Ctx, line: number) => { const most = shown(ctx.built, line * 0.05); return ctx.built.unit === 'in' ? Math.max(0.25, most) : Math.max(4, most); };
const SWATCHES: Options = [...new Map([...Object.values(UK), ...Object.values(US)].map((s) => [s.hex, s.name])).entries()];

function strokeFields(ctx: Ctx, d: Doc, key: string, line: number): Field[] {
  const now = editsOf(d).stroke[key] ?? { w: 0, colour: '' };
  const write = (d: Doc, c: { w?: number; colour?: string }) => {
    const next = { ...(editsOf(d).stroke[key] ?? { w: 0, colour: '' }), ...c };
    const stroke = { ...editsOf(d).stroke };
    if (next.w > 0 || next.colour) stroke[key] = next; else delete stroke[key];
    return withEdits(d, { stroke });
  };
  const out: Field[] = [{ t: 'num', label: 'Stroke', value: shown(ctx.built, now.w), min: 0, max: strokeMost(ctx, line), step: ctx.built.unit === 'in' ? 0.05 : 1, unit: unitOf(ctx.built), slider: true, set: (d, v) => write(d, { w: fromShown(ctx.built, v) }) }];
  if (now.w > 0) out.push({ t: 'colour', label: 'Stroke colour', value: now.colour, options: [['', 'Same as the text'], ...SWATCHES], set: (d, colour) => write(d, { colour }) });
  return out;
}

// ---------------------------------------------------------------- an added or free item
function itemPanel(ctx: Ctx, d: Doc, item: FreeItem): Panel {
  const id = item.id, unit = unitOf(ctx.built);
  const set = (c: Partial<FreeItem>) => (d: Doc) => setItem(d, id, c);
  const size = (label: string, key: 'w' | 'h' | 'radius' | 'strokeW', min = 0): Field =>
    ({ t: 'num', label, value: shown(ctx.built, item[key]), unit, min: shown(ctx.built, min), set: (d, v) => setItem(d, id, { [key]: fromShown(ctx.built, v) }) });
  const colour = (label: string, key: 'fill' | 'stroke', none?: string): Field =>
    ({ t: 'colour', label, value: item[key], options: none ? [['', none], ...SWATCHES] : SWATCHES, set: (d, v) => setItem(d, id, { [key]: v }) });
  const fields: Field[] = [];
  if (item.kind === 'text') {
    fields.push(
      { t: 'text', label: 'Words', value: item.text, prop: 'text', lines: true, set: (d, text) => set({ text })(d) },
      { t: 'pick', label: 'Font', value: item.font, font: true, options: ctx.fonts, set: (d, font) => set({ font })(d) },
      size('Letter height', 'h'), colour('Colour', 'fill'),
      ...(isAlphabet(item.font) ? [] : [{ t: 'pick' as const, label: 'Thickness', value: item.weight ?? 'own', options: [['own', "The font's own"], ['match', 'Match the Transport lettering']] as Options, set: (d: Doc, v: string) => set({ weight: v as 'own' | 'match' })(d) }]),
      { t: 'num', label: 'Stroke', value: shown(ctx.built, item.strokeW), min: 0, max: strokeMost(ctx, item.h), step: ctx.built.unit === 'in' ? 0.05 : 1, unit, slider: true, set: (d, v) => set({ strokeW: fromShown(ctx.built, v) })(d) },
    );
    if (item.strokeW > 0) fields.push(colour('Stroke colour', 'stroke', 'Same as the text'));
    fields.push(
      { t: 'pick', label: 'Line up', value: item.align, options: [['left', 'Left'], ['centre', 'Centre'], ['right', 'Right']], set: (d, align) => set({ align: align as FreeItem['align'] })(d) },
      { t: 'num', label: 'Line spacing', value: Math.round((item.lead ?? 1) * 100), unit: '%', min: 60, max: 300, step: 5, set: (d, v) => set({ lead: Math.min(3, Math.max(0.6, v / 100)) })(d) },
      { t: 'num', label: 'Letter spacing', value: Math.round((item.track ?? 0) * 100), unit: '%', min: -10, max: 100, step: 1, set: (d, v) => set({ track: Math.min(1, Math.max(-0.1, v / 100)) })(d) },
    );
  } else if (item.kind === 'arrow') {
    fields.push({ t: 'pick', label: 'Arrow style', value: item.glyph ?? 'ahead', options: arrowsFor(d.country), set: (d, glyph) => set({ glyph })(d) }, size('Size', 'h'), colour('Colour', 'fill'));
  } else if (item.kind === 'symbol') {
    fields.push({ t: 'pick', label: 'Symbol', value: item.glyph ?? 'lorry', options: SYMBOL_NAMES, set: (d, glyph) => set({ glyph })(d) }, size('Height', 'h'), colour('Colour', 'fill'));
  } else if (item.kind === 'sign') {
    fields.push(size('Width', 'w', 1));
  } else if (item.kind === 'image') {
    fields.push({ t: 'num', label: 'Width', value: shown(ctx.built, item.w), unit, min: 0, set: (d, v) => { const w = fromShown(ctx.built, v); return w > 0 ? setItem(d, id, { w, h: (item.h * w) / item.w }) : d; } }, { t: 'note', label: 'A picture you added is not part of any standard.' });
  } else if (item.kind === 'copy') {
    fields.push({ t: 'num', label: 'Width', value: shown(ctx.built, item.w), unit, min: 0, set: (d, v) => { const w = fromShown(ctx.built, v); return w > 0 ? setItem(d, id, { w, h: (item.h * w) / item.w }) : d; } });
  } else if (item.kind === 'frame') {
    fields.push(
      size('Width', 'w', 1), size('Height', 'h', 1), colour('Face', 'fill'), size('Corner radius', 'radius'), size('Border width', 'strokeW'), colour('Border colour', 'stroke', 'None'),
      { t: 'action', label: 'Fit the board to what is on it', run: (d) => fitBoard(d, id) },
    );
  } else {
    fields.push(
      { t: 'pick', label: 'Shape', value: item.shape, options: SHAPE_NAMES, set: (d, shape) => set({ shape: shape as FreeItem['shape'] })(d) },
      size('Width', 'w', 0), size('Height', 'h', 0), colour('Fill', 'fill', 'None'),
    );
    if (item.shape === 'rect') fields.push(size('Corner radius', 'radius'));
    if (item.shape !== 'arrow') fields.push(size('Border width', 'strokeW'), colour('Border colour', 'stroke', 'None'));
  }
  if (item.kind === 'arrow' || item.kind === 'symbol' || item.kind === 'shape' || item.kind === 'sign' || item.kind === 'copy' || item.kind === 'image') {
    fields.push(
      { t: 'check', label: 'Mirror left to right', value: !!item.flipX, set: (d, flipX) => set({ flipX })(d) },
      { t: 'check', label: 'Mirror top to bottom', value: !!item.flipY, set: (d, flipY) => set({ flipY })(d) },
    );
  }
  const boards = framesOf(d);
  if (boards.length && item.kind !== 'frame') {
    fields.push({ t: 'pick', label: 'On board', value: item.parent ?? '', options: [['', 'The backing board'], ...boards.map((f, i) => [f.id, editsOf(d).names?.[f.id] ?? `Board ${i + 1}`] as const)], set: (d, to) => reparent(d, id, to) });
  }
  if (item.kind !== 'sign' && item.kind !== 'frame') fields.push({ t: 'num', label: 'Turn', value: item.rot, unit: '°', min: -180, max: 180, step: 5, set: (d, rot) => set({ rot })(d) });
  return { title: ITEM_NAMES[item.kind], fields: [...fields, ...placeFields(ctx, d, id)], remove: (d) => removePart(d, id) };
}

// ---------------------------------------------------------------- one part of a drawing
export function partPanel(ctx: Ctx, d: Doc, key: string): Panel | null {
  const item = findItem(d, key);
  if (item) return itemPanel(ctx, d, item);
  const drawn = ctx.built.parts.some((p) => p.key === key);
  const m = /^(.*)\.(\d+)$/.exec(key);
  const [group, i] = m ? [m[1], Number(m[2])] : [key, -1];
  const u = d.uk, s = d.us, type = typeOf(d);
  const title = partName(d, key, ctx.built).kind;
  let fields: Field[] = [];
  const loose = (k: string, standard: string): Field => fontPick(ctx, standard, u.fonts?.[k], (d, v) => uk(d, { fonts: { ...d.uk.fonts, [k]: v ?? '' } }));
  const signFont = FONT_NAMES[UK_SCHEMES[roadOf(u)].font];

  if (type === 'custom' && group === 'lines') {
    const l = d.custom.lines[i];
    const set = (d: Doc, c: Partial<typeof l>): Doc => ({ ...d, custom: { ...d.custom, lines: at(d.custom.lines, i, c) } });
    if (l) fields = [
      { t: 'text', label: 'Words', value: l.text, prop: 'text', set: (d, text) => set(d, { text }) },
      { t: 'pick', label: 'Font', value: l.font, font: true, options: ctx.fonts, set: (d, font) => set(d, { font }) },
      { t: 'num', label: 'Size', value: l.size, min: 0.4, max: 2, step: 0.1, set: (d, size) => set(d, { size }) },
    ];
  } else if (d.country === 'uk' && !d.picture) {
    if (group === 'rows' && u.rows[i]) {
      const set = (d: Doc, c: Partial<UkDoc['rows'][number]>) => uk(d, { rows: at(d.uk.rows, i, c) });
      fields = armFields(ctx, d, u.rows[i], set, false, [{ t: 'pick', label: 'Arrow', value: String(u.rows[i].angle), options: ANGLES, set: (d, v) => set(d, { angle: Number(v) }) }]);
    } else if (group === 'arrow.rows' && u.rows[i]) {
      fields = [{ t: 'pick', label: 'Points', value: String(u.rows[i].angle), options: ANGLES, set: (d, v) => uk(d, { rows: at(d.uk.rows, i, { angle: Number(v) }) }) }];
    } else if ((group === 'exits' || group === 'arm.exits') && u.exits[i]) {
      const set = (d: Doc, c: Partial<UkDoc['exits'][number]>) => uk(d, { exits: at(d.uk.exits, i, c) });
      const turn: Field = { t: 'num', label: 'Direction', value: u.exits[i].bearing, min: -135, max: 135, step: 5, unit: '°', set: (d, bearing) => set(d, { bearing }) };
      fields = group === 'exits' ? armFields(ctx, d, u.exits[i], set, false, [turn]) : [turn, { t: 'note', label: '0° is straight on, -90° is left and 90° is right. You can also drag the road round.' }];
    } else if (group === 'junction' || key.startsWith('junction.')) {
      const side = key.slice(9) as 'left' | 'ahead' | 'right';
      if (u.junction[side]) fields = armFields(ctx, d, u.junction[side], (d, c) => uk(d, { junction: { ...d.uk.junction, [side]: { ...d.uk.junction[side], ...c } } }), false);
    } else if (key === 'flag' || key === 'arrow.flag' || key === 'flag.distance') {
      const set = (d: Doc, c: Partial<UkDoc['flag']>) => uk(d, { flag: { ...d.uk.flag, ...c } });
      const points: Field = { t: 'pick', label: 'Points', value: u.flag.dir, options: [['left', 'Left'], ['right', 'Right']], set: (d, v) => set(d, { dir: v as 'left' | 'right' }) };
      const distance: Field = { t: 'text', label: 'Distance', value: u.flag.distance, prop: 'distance', hint: '½ m', set: (d, distance) => set(d, { distance }) };
      fields = key === 'flag' ? armFields(ctx, d, u.flag, set, true, [points, distance]) : key === 'arrow.flag' ? [points] : [distance];
    } else if (key === 'confirm.route') {
      fields = [{ t: 'text', label: 'Road number', value: u.confirm.route, prop: 'route', set: (d, route) => uk(d, { confirm: { ...d.uk.confirm, route } }) }, loose('confirm.route', signFont)];
    } else if (group === 'confirm.dests' && u.confirm.dests[i]) {
      const v = u.confirm.dests[i];
      const set = (d: Doc, c: Partial<typeof v>) => uk(d, { confirm: { ...d.uk.confirm, dests: at(d.uk.confirm.dests, i, c) } });
      fields = [
        { t: 'text', label: 'Place name', value: v.name, prop: 'names', set: (d, name) => set(d, { name }) },
        fontPick(ctx, signFont, v.font, (d, font) => set(d, { font })),
        { t: 'text', label: 'Miles', value: v.miles, prop: 'miles', set: (d, miles) => set(d, { miles }) },
        { t: 'text', label: secondLabel(u), value: u.lang === 'en' ? '' : v.alt, prop: 'alt', hint: 'Optional', set: (d, alt) => set(secondSet(d, alt), { alt }) },
      ];
    } else if (key === 'motorway.arm') {
      const set = (d: Doc, c: Partial<Arm>) => uk(d, { motorway: { ...d.uk.motorway, arm: { ...d.uk.motorway.arm, ...c } } });
      fields = armFields(ctx, d, u.motorway.arm, set, true);
    } else if (key === 'motorway.junction') {
      fields = [{ t: 'text', label: 'Junction number', value: u.motorway.junction, prop: 'junction', set: (d, junction) => uk(d, { motorway: { ...d.uk.motorway, junction } }) }, loose('motorway.junction', 'Transport Medium')];
    } else if (key === 'motorway.distance') {
      fields = [{ t: 'text', label: 'Miles', value: u.motorway.distance, prop: 'distance', set: (d, distance) => uk(d, { motorway: { ...d.uk.motorway, distance } }) }, loose('motorway.distance', signFont)];
    } else if (key === 'map' && type === 'motorway') {
      fields = [{ t: 'pick', label: 'Exit side', value: u.motorway.arrow, options: [['left', 'Left'], ['right', 'Right']], set: (d, v) => uk(d, { motorway: { ...d.uk.motorway, arrow: v as 'left' | 'right' } }) }];
    } else if (key === 'map' || key === 'ring' || key === 'stem') {
      fields = [
        { t: 'pick', label: 'Road you are on', value: u.approach, options: APPROACH, set: (d, v) => uk(d, { approach: v as UkStatus }) },
        { t: 'pick', label: 'Side names sit', value: u.sideLegend, options: [['below', 'Below the arm'], ['above', 'Above the arm']], set: (d, v) => uk(d, { sideLegend: v as 'below' | 'above' }) },
      ];
    } else if (key === 'junctionName') {
      fields = [{ t: 'text', label: 'Junction name', value: u.junctionName, prop: 'junctionName', lines: true, set: (d, junctionName) => uk(d, { junctionName }) }, loose('junctionName', signFont)];
    } else if (key === 'plate') {
      const set = (d: Doc, c: Partial<UkDoc['plate']>) => uk(d, { plate: { ...d.uk.plate, ...c } });
      fields = [
        { t: 'text', label: 'Message', value: u.plate.lines, prop: 'lines', lines: true, set: (d, lines) => set(d, { lines }) },
        fontPick(ctx, signFont, u.plate.font, (d, font) => set(d, { font })),
        { t: 'text', label: secondLabel(u), value: u.lang === 'en' ? '' : u.plate.alt, prop: 'alt', hint: 'Optional', lines: true, set: (d, alt) => set(secondSet(d, alt), { alt }) },
      ];
    } else if (key === 'lanes.exit' || key === 'lanes.ahead') {
      const side = key.slice(6) as 'exit' | 'ahead';
      const g = u.lanes[side];
      const set = (d: Doc, c: Partial<LaneGroup>) => uk(d, { lanes: { ...d.uk.lanes, [side]: { ...d.uk.lanes[side], ...c } } });
      const extra: Field[] = [laneCount(d, side)];
      if (g.route.trim()) extra.push({ t: 'pick', label: 'Road number goes', value: g.place, options: [['own', 'On its own line'], ['right', 'Own line, on the right'], ['beside', 'Beside the last name']], set: (d, v) => set(d, { place: v as LaneGroup['place'] }) });
      fields = armFields(ctx, d, g, set, true, extra);
    } else if (key === 'lanes.junction') {
      fields = [{ t: 'text', label: 'Junction number', value: u.lanes.junction, prop: 'junction', set: (d, junction) => uk(d, { lanes: { ...d.uk.lanes, junction } }) }, loose('lanes.junction', 'Transport Medium')];
    } else if (key === 'lanes.distance') {
      fields = [laneMiles(d), loose('lanes.distance', signFont)];
    } else if (key === 'marking' || key === 'lines' || key.startsWith('bar.') || key.startsWith('arrow.lanes.')) {
      fields = [laneLayout(d), ...(key === 'marking' ? [laneChevrons(d)] : [laneCount(d, 'exit'), laneCount(d, 'ahead')])];
    } else if (key === 'official.plate') {
      fields = plateFields(ctx, d);
    } else if (group === 'words' && u.type === 'official' && wordsOf(officialFor(u.official).id)[i]) {
      // The sign's own wording, set again from what is typed, in the lettering it was drawn in.
      const block = wordsOf(officialFor(u.official).id)[i]!;
      const was = u.official.words?.[i];
      const rule = block.ph !== undefined ? undefined : VARIANTS[officialFor(u.official).code];
      const put = (d: Doc, text: string | undefined) => {
        if (text !== undefined && guarded(d) && rule && !rule.words) return d;
        const words = { ...(d.uk.official.words ?? {}) };
        if (text === undefined || text === defaultText(block)) delete words[i]; else words[i] = text;
        return official(d, { words });
      };
      if (guarded(d) && rule && !rule.words) {
        fields = [{ t: 'note', label: `${blockText(block).replace(/\n/g, ' / ')}: ${rule.ref} lets nothing on this sign's wording vary.${rule.allowed.length ? ` It permits: ${rule.allowed.join('; ')}.` : ''}` }, { t: 'action', label: 'Leave TSRGD to write your own words', run: leaveStandard }];
      } else {
        fields = [{ t: 'text', label: 'Words', value: was ?? defaultText(block), prop: 'text', lines: true, hint: block.ph !== undefined ? 'Any place name' : rule ? undefined : 'Not yet checked against this sign\'s table entry', set: (d, text) => put(d, text) }];
        if (rule?.allowed.length) fields.push({ t: 'note', label: `${rule.ref} permits: ${rule.allowed.join('; ')}.` });
        if (was !== undefined) fields.push({ t: 'action', label: 'Put the sign\'s own words back', run: (d) => put(d, undefined) });
      }
      // Where the words sit in their room. TSRGD fixes this for every block but a place name.
      if (block.ph !== undefined || !guarded(d)) {
        const now = u.official.align?.[i] ?? block.a;
        fields.push({
          t: 'pick', label: 'Line up', value: now, options: [['l', 'Left'], ['c', 'Centre'], ['r', 'Right']],
          set: (d, v) => {
            const align = { ...(d.uk.official.align ?? {}) };
            if (v === block.a) delete align[i]; else align[i] = v as 'l' | 'c' | 'r';
            return official(d, { align });
          },
        });
      }
    } else if (group === 'art') {
      fields = [{ t: 'action', label: 'Type over this', run: (d) => typeOver(ctx, d, key) }];
    }
  } else if (d.country === 'us' && !d.picture) {
    const sFont = (k: string): Field => fontPick(ctx, 'FHWA', s.fonts?.[k], (d, v) => us(d, { fonts: { ...d.us.fonts, [k]: v ?? '' } }));
    if (group === 'shields' && s.shields[i]) {
      const v = s.shields[i];
      const set = (d: Doc, c: Partial<typeof v>) => us(d, { shields: at(d.us.shields, i, c) });
      fields = [
        { t: 'text', label: 'Route number', value: v.number, prop: 'number', set: (d, n) => set(d, { number: n.slice(0, 4) }) },
        { t: 'pick', label: 'Shield', value: v.kind, options: SHIELDS, set: (d, kind) => set(d, { kind: kind as typeof v.kind }) },
        { t: 'pick', label: 'Direction', value: v.dir, prop: 'dir', options: CARDINALS, set: (d, dir) => set(d, { dir }) },
        fontPick(ctx, 'FHWA', v.font, (d, font) => set(d, { font })),
      ];
    } else if (group === 'dests') {
      const set = (d: Doc, v: string) => { const list = lines(d.us.dests); list[i] = v.replace(/\n/g, ' '); return us(d, { dests: list.join('\n') }); };
      fields = [{ t: 'text', label: 'Place name', value: lines(s.dests)[i] ?? '', prop: 'name', set }, sFont('dests')];
    } else if (key === 'distance') {
      fields = [{ t: 'text', label: 'Distance', value: s.distance, prop: 'distance', hint: '1 MILE', set: (d, distance) => us(d, { distance }) }, sFont('distance'), bottomPick(d)];
    } else if (key === 'arrow.bottom') {
      fields = [{ t: 'pick', label: 'Points', value: s.arrow, options: US_ARROWS, set: (d, v) => us(d, { arrow: v as UsDoc['arrow'] }) }, bottomPick(d)];
    } else if (key === 'bottom') {
      fields = [bottomPick(d), sFont('bottom')];
    } else if (key === 'exit') {
      fields = [
        { t: 'text', label: 'Exit number', value: s.exit.number, prop: 'number', set: (d, number) => us(d, { exit: { ...d.us.exit, number } }) },
        { t: 'pick', label: 'Side', value: s.exit.side, options: [['right', 'Right'], ['left', 'Left']], set: (d, v) => us(d, { exit: { ...d.us.exit, side: v as 'right' | 'left' } }) },
        sFont('exit'),
      ];
    } else if ((group === 'lines' || group === 'arrow.lines') && s.lines[i]) {
      const v = s.lines[i];
      const set = (d: Doc, c: Partial<typeof v>) => us(d, { lines: at(d.us.lines, i, c) });
      const arrowPick: Field = { t: 'pick', label: 'Arrow', value: v.arrow, options: [['left', 'Left'], ['up', 'Ahead'], ['right', 'Right']], set: (d, a) => set(d, { arrow: a as typeof v.arrow }) };
      fields = group === 'arrow.lines' ? [arrowPick] : [
        { t: 'text', label: 'Place name', value: v.name, prop: 'name', set: (d, name) => set(d, { name }) },
        fontPick(ctx, 'FHWA', v.font, (d, font) => set(d, { font })),
        { t: 'text', label: 'Miles', value: v.distance, prop: 'distance', set: (d, distance) => set(d, { distance }) },
        arrowPick,
      ];
    } else if (key === 'street') {
      const set = (d: Doc, c: Partial<UsDoc['street']>) => us(d, { street: { ...d.us.street, ...c } });
      fields = [
        { t: 'text', label: 'Street name', value: s.street.name, prop: 'name', set: (d, name) => set(d, { name }) },
        { t: 'text', label: 'Suffix', value: s.street.suffix, prop: 'suffix', set: (d, suffix) => set(d, { suffix }) },
        { t: 'text', label: 'Block number', value: s.street.block, prop: 'block', set: (d, block) => set(d, { block }) },
        sFont('street'),
      ];
    } else if (key === 'marker' || key === 'marker.dir' || key === 'arrow.marker') {
      const set = (d: Doc, c: Partial<UsDoc['marker']>) => us(d, { marker: { ...d.us.marker, ...c } });
      const dir: Field = { t: 'pick', label: 'Direction', value: s.marker.dir, prop: 'dir', options: CARDINALS, set: (d, dir) => set(d, { dir }) };
      const arrowPick: Field = { t: 'pick', label: 'Arrow', value: s.marker.arrow, options: [['none', 'None'], ...US_ARROWS], set: (d, v) => set(d, { arrow: v as UsDoc['marker']['arrow'] }) };
      fields = key === 'marker.dir' ? [dir] : key === 'arrow.marker' ? [arrowPick] : [
        { t: 'text', label: 'Route number', value: s.marker.number, prop: 'number', set: (d, n) => set(d, { number: n.slice(0, 4) }) },
        { t: 'pick', label: 'Shield', value: s.marker.kind, options: SHIELDS, set: (d, kind) => set(d, { kind: kind as UsDoc['marker']['kind'] }) },
        dir, arrowPick, sFont('marker'),
      ];
    } else if (key === 'speed') {
      fields = [
        { t: 'text', label: 'Speed', value: s.speed.value, prop: 'value', set: (d, v) => us(d, { speed: { ...d.us.speed, value: v.replace(/\D/g, '').slice(0, 3) } }) },
        { t: 'pick', label: 'Sign size', value: s.speed.size, options: Object.entries(SPEED_SIZES).map(([k, v]) => [k, `${k.replace('x', ' × ')} in: ${v}`] as const), set: (d, size) => us(d, { speed: { ...d.us.speed, size } }) },
        sFont('speed'),
      ];
    } else if (key === 'word') {
      fields = [
        { t: 'text', label: 'Words', value: s.word.text, prop: 'text', lines: true, set: (d, text) => us(d, { word: { ...d.us.word, text } }) },
        { t: 'pick', label: 'Sign size', value: String(s.word.size), options: [24, 30, 36, 48].map((v) => [String(v), `${v} in`] as const), set: (d, v) => us(d, { word: { ...d.us.word, size: Number(v) } }) },
        sFont('word'),
      ];
    } else if (group === 'art') {
      fields = [{ t: 'action', label: 'Type over this', run: (d) => typeOver(ctx, d, key) }];
    }
  } else if (group === 'art') {
    fields = [{ t: 'action', label: 'Type over this', run: (d) => typeOver(ctx, d, key) }];
  }
  if (!drawn && !fields.length) return null;
  return { title, fields: guardFields(d, [...fields, ...pieceColours(ctx, d, key), ...placeFields(ctx, d, key)]), remove: (d) => removePart(d, key) };
}

/** One colour row for each colour a piece of a drawing is made of, so that any of them can be changed. */
function pieceColours(ctx: Ctx, d: Doc, key: string): Field[] {
  if (!/^art\.\d+$/.test(key)) return [];
  const part = ctx.built.parts.find((p) => p.key === key);
  const was = part?.colours ?? [];
  const now = editsOf(d).colours?.[key] ?? {};
  const write = (d: Doc, from: string, to: string) => {
    const all = { ...(editsOf(d).colours ?? {}) };
    const mine = { ...(all[key] ?? {}) };
    if (to === from) delete mine[from]; else mine[from] = to;
    if (Object.keys(mine).length) all[key] = mine; else delete all[key];
    return withEdits(d, { colours: all });
  };
  return was.map((from, i): Field => {
    const value = now[from] ?? from;
    const options: Options = [[from, 'As drawn'], ...SWATCHES.filter(([v]) => v.toLowerCase() !== from.toLowerCase())];
    return { t: 'colour', label: was.length > 1 ? `Colour ${i + 1}` : 'Colour', value, options, set: (d, to) => write(d, from, to) };
  });
}

/** Swaps a piece of a library picture for words of your own, in its place and at its height. */
export function typeOver(ctx: Ctx, d: Doc, key: string): Doc {
  const part = ctx.built.parts.find((p) => p.key === key);
  if (!part) return d;
  const { x, y, w, h } = part.box;
  const cap = h * 0.82;
  const item: FreeItem = {
    id: `t-${key.replace(/\./g, '-')}`, kind: 'text', x: x + w / 2, y: y + h / 2 + cap * 0.18, w: 0, h: cap, rot: 0,
    fill: '#000000', stroke: '', strokeW: 0, radius: 0, text: 'Text', font: d.country === 'us' ? 'fhwa-d' : 'transport-heavy', align: 'centre', shape: 'rect', sign: '',
  };
  const e = editsOf(d);
  return withEdits(d, { hidden: [...new Set([...e.hidden, key])], added: [...e.added.filter((v) => v.id !== item.id), item] });
}

// ---------------------------------------------------------------- choices used in more than one place
const SHIELDS: Options = [['interstate', 'Interstate'], ['us', 'US route'], ['state', 'State route']];
const CARDINALS: Options = [['', 'None'], ['NORTH', 'North'], ['SOUTH', 'South'], ['EAST', 'East'], ['WEST', 'West']];
const US_ARROWS: Options = [['left', 'Left'], ['up-left', 'Up left'], ['up', 'Up'], ['up-right', 'Up right'], ['right', 'Right'], ['down', 'Down']];
const SERIES: Options = [['fhwa-em', 'E (modified)'], ['fhwa-e', 'E'], ['fhwa-f', 'F'], ['fhwa-d', 'D'], ['fhwa-c', 'C'], ['fhwa-b', 'B']];
const bottomPick = (d: Doc): Field => ({ t: 'pick', label: 'Bottom of the sign', value: d.us.bottom, options: [['distance', 'Distance'], ['arrow', 'Arrow'], ['exitonly', 'Exit only panel'], ['none', 'Nothing']], set: (d, v) => us(d, { bottom: v as UsDoc['bottom'] }) });

const lane = (d: Doc, c: Partial<UkDoc['lanes']>) => uk(d, { lanes: { ...d.uk.lanes, ...c } });
const laneCount = (d: Doc, side: 'exit' | 'ahead'): Field => {
  const split = d.uk.lanes.layout === 'split';
  const most = side === 'exit' ? 2 : split ? 2 : 4;
  return {
    t: 'pick', label: side === 'exit' ? (split ? 'Lanes to the left' : 'Lanes leaving') : split ? 'Lanes to the right' : d.uk.lanes.layout === 'over' ? 'Lanes under this face' : 'Lanes going ahead', value: String(d.uk.lanes[side].lanes),
    options: [1, 2, 3, 4].slice(0, most).map((n) => [String(n), String(n)] as const), set: (d, v) => lane(d, { [side]: { ...d.uk.lanes[side], lanes: Number(v) } }),
  };
};
const laneLayout = (d: Doc): Field => ({ t: 'pick', label: 'Lane sign', value: d.uk.lanes.layout, options: [['wedge', 'At the exit'], ['plain', 'Before the exit'], ['split', 'Road splits in two'], ['over', 'Gantry face over its lanes']], set: (d, v) => lane(d, { layout: v as UkDoc['lanes']['layout'] }) });
const laneChevrons = (d: Doc): Field => ({ t: 'pick', label: 'Chevrons', value: d.uk.lanes.chevrons, options: [['auto', 'Automatic'], ['low', 'Low'], ['raised', 'Raised']], set: (d, v) => lane(d, { chevrons: v as UkDoc['lanes']['chevrons'] }) });
const laneRoad = (d: Doc): Field => ({ t: 'num', label: 'Width of one road lane', value: d.uk.lanes.laneWidth ?? 0, min: 0, max: 5000, step: 50, unit: 'mm', set: (d, v) => lane(d, { laneWidth: v > 0 ? Math.round(v) : undefined }) });
const laneMiles = (d: Doc): Field => ({ t: 'pick', label: 'Miles to the exit', prop: 'distance', value: d.uk.lanes.distance, options: [...new Set(['', ...LANE_DISTANCES, d.uk.lanes.distance])].map((v) => [v, v || 'None'] as const), set: (d, distance) => lane(d, { distance }) });

// ---------------------------------------------------------------- official signs
const EXTRA_NAMES: Record<string, string> = { '511': 'Reduce speed now', '513.2': 'Advised maximum speed', '513.1A': 'Lorries overturning', '817.2': 'Escape lane' };
const official = (d: Doc, c: Partial<OfficialDoc>) => uk(d, { official: { ...d.uk.official, ...c } });

/** What the law lets a plate say under this sign. */
function plateFields(ctx: Ctx, d: Doc): Field[] {
  const o = d.uk.official, sign = officialFor(o);
  const round = sign.shape === 'circle';
  const option = WARNING[sign.group]?.[o.plate];
  const combos = CIRCLE[sign.group]?.plates ?? [];
  const set8 = o.circle.split(',').map(Number);
  const needs = (...p: number[]) => round && !!o.circle && p.some((v) => set8.includes(v));
  const out: Field[] = [];
  if (round && combos.length) out.push({ t: 'pick', label: 'The plate says', value: o.circle, options: [['', 'No plate'], ...combos.map((c) => [c.join(','), comboLabel(c)] as const)], set: (d, circle) => official(d, { circle }) });
  if (!round && WARNING[sign.group]) out.push({ t: 'pick', label: 'The plate says', value: String(o.plate), options: [['-1', 'No plate'], ...WARNING[sign.group].map((w, i) => [String(i), warningLabel(w)] as const)], set: (d, v) => official(d, { plate: Number(v), word: 0 }) });
  if (!round && option && option.words.length > 1) out.push({ t: 'pick', label: 'Words', value: String(o.word), options: option.words.map((w, i) => [String(i), w] as const), set: (d, v) => official(d, { word: Number(v) }) });
  if (!round && option?.safe) out.push({ t: 'text', label: 'Height limit', value: o.height, set: (d, height) => official(d, { height }) });
  if ((!round && option && option.distance !== 'no') || needs(4, 7, 10)) out.push({ t: 'text', label: 'Distance', value: o.distance, hint: '400 yds', set: (d, distance) => official(d, { distance }) });
  if (!round && option && option.arrow !== 'no') {
    out.push({
      t: 'pick', label: 'Plate arrow', value: option.arrow === 'required' ? o.arrow || 'left' : o.arrow,
      options: [...(option.arrow === 'required' ? [] : [['', 'None'] as const]), ['left', 'Left'] as const, ['right', 'Right'] as const, ...(option.arrow === 'optional-or-both' ? [['both', 'Both ways'] as const] : [])],
      set: (d, arrow) => official(d, { arrow: arrow as OfficialDoc['arrow'] }),
    });
  }
  if (needs(6, 7, 16)) out.push({ t: 'pick', label: needs(16) ? 'Cargo' : 'Hazard', value: o.ice, options: needs(16) ? [['ice', 'Explosives'], ['snow', 'Inflammables or explosives']] : [['ice', 'Ice'], ['snow', 'Snowdrifts']], set: (d, ice) => official(d, { ice: ice as OfficialDoc['ice'] }) });
  if (needs(8, 13)) out.push(
    { t: 'text', label: 'Days', value: o.days, hint: 'Every day', set: (d, days) => official(d, { days }) },
    { t: 'text', label: 'Times', value: o.times, hint: '8 am - 6 pm', set: (d, times) => official(d, { times }) },
  );
  for (const c of needs(3) ? CLASSES_3 : needs(11) ? CLASSES_11 : needs(15) ? CLASSES_15 : []) {
    out.push({ t: 'check', label: c, value: o.classes.includes(c), set: (d, on) => official(d, { classes: needs(11) ? [c] : on ? [...d.uk.official.classes, c] : d.uk.official.classes.filter((v) => v !== c) }) });
  }
  if (round ? o.circle : option) {
    const words = plateText(sign, { ...o, own: '' }, true)?.groups.flat().join('\n') ?? '';
    out.push({ t: 'text', label: 'Words on the plate', value: o.own || words, prop: 'plate', lines: true, set: (d, v) => official(d, { own: v.trim() === words.trim() ? '' : v }) });
    out.push({ t: 'pick', label: 'Plate letter height', value: String(o.xh), options: [['0', `Match the sign (${plateXh(sign, { ...o, xh: 0 })} mm)`], ...PLATE_HEIGHTS.map((v) => [String(v), `${v} mm`] as const)], set: (d, v) => official(d, { xh: Number(v) }) });
    out.push(fontPick(ctx, 'Transport Heavy', o.font, (d, font) => official(d, { font })));
  }
  return out;
}

function officialFields(ctx: Ctx, d: Doc): Field[] {
  const o = d.uk.official, sign = officialFor(o);
  const versions = OFFICIAL.filter((s) => s.group === sign.group);
  const size = signSize(sign, o).size;
  const out: Field[] = [];
  if (versions.length > 1) out.push({ t: 'pick', label: 'Version', value: sign.id, options: versions.map((v) => [v.id, `${v.code} · ${v.name}`] as const), set: (d, id) => official(d, { id }) });
  if (bySize(sign)) out.push({ t: 'pick', label: sign.shape === 'circle' ? 'Diameter' : 'Height', value: String(size), options: sign.sizes!.map((v) => [String(v), `${v} mm`] as const), set: (d, v) => official(d, { size: Number(v) }) });
  else out.push({ t: 'num', label: 'Width', value: size, min: 50, max: 20000, step: 10, unit: 'mm', set: (d, v) => official(d, { size: v }) });
  if (sign.code === '515') {
    out.push({ t: 'num', label: 'Chevrons', value: chevronCount(o.chevrons), min: CHEVRON.min, max: CHEVRON.max, step: 1, set: (d, v) => official(d, { chevrons: v }) });
    out.push({ t: 'pick', label: 'Chevrons point', value: o.right ? 'right' : 'left', options: [['left', 'To the left'], ['right', 'To the right']], set: (d, v) => official(d, { right: v === 'right' }) });
  }
  const join = LANE_JOIN[sign.code];
  if (join) out.push({ t: 'num', label: 'Lanes on the main road', value: joinLanes(sign.code, o.lanes), min: join.base, max: join.max, step: 1, set: (d, v) => official(d, { lanes: v }) });
  if (permittedPlates(sign) > 0) out.push(...plateFields(ctx, d));
  for (const c of (EXTRA[sign.group] ?? []).filter((c) => byCode(c))) {
    const picks = OFFICIAL.filter((s) => s.code === c || s.code.startsWith(`${c}V`));
    const on = o.extra.find((v) => picks.some((p) => p.code === v)) ?? '';
    out.push({ t: 'pick', label: EXTRA_NAMES[c] ?? c, value: on, options: [['', 'Not shown'], ...picks.map((p) => [p.code, p.code] as const)], set: (d, v) => official(d, { extra: [...d.uk.official.extra.filter((x) => !picks.some((p) => p.code === x)), ...(v ? [v] : [])] }) });
  }
  return out;
}

// ---------------------------------------------------------------- the whole sign
const typeOptions = (d: Doc): Options => SIGN_TYPES[d.country].filter(([v]) => v !== 'official' && v !== 'free').map(([v, l]) => [v, l] as const);

/** Changing what kind of sign it is keeps its words and drops changes that no longer have anything to apply to. */
export function setType(d: Doc, type: string): Doc {
  const e = editsOf(d);
  const next = d.country === 'uk' ? uk(d, { type: type as UkDoc['type'] }) : us(d, { type: type as UsDoc['type'] });
  return withEdits(next, { moves: {}, hidden: [], stroke: {}, added: e.added });
}

/** A library drawing's border and background as the two colours of the sign, as on a blank sign. */
function drawingColours(ctx: Ctx, d: Doc): Field[] {
  const { background, border } = bodyOf(ctx.built.nodes);
  // Every piece of the body in that colour changes together, so the sign has one border and one background.
  const named = (keys: string[], label: string): Field[] => {
    if (!keys.length) return [];
    const colours = (dd: Doc, k: string) => pieceColours(ctx, dd, k) as Extract<Field, { t: 'colour' }>[];
    const first = colours(d, keys[0]);
    return first.map((f, i): Field => ({ ...f, label: first.length > 1 ? `${label} ${i + 1}` : label, set: (dd: Doc, to: string) => keys.reduce((acc, k) => colours(acc, k)[i]?.set(acc, to) ?? acc, dd) }));
  };
  return [...named(border, 'Border colour'), ...named(background, 'Background colour')];
}

export function signPanel(ctx: Ctx, d: Doc): SignPanel {
  const out = signPanelRaw(ctx, d);
  if (d.picture || (d.country === 'uk' && d.uk.type === 'official')) {
    const at = out.fields.findIndex((v) => v.t === 'note');
    out.fields.splice(at < 0 ? out.fields.length : at, 0, ...drawingColours(ctx, d));
  }
  out.fields = guardFields(d, out.fields);
  if (d.country === 'uk' && d.uk.lang !== 'en' && !d.picture) {
    // The second-language names sit here with the sign, so nobody has to find them part by part.
    const names: Field[] = [];
    const used = new Map<string, number>();
    for (const r of out.rows) {
      const alt = partPanel(ctx, d, r.key)?.fields.find((v) => v.t === 'text' && v.prop === 'alt');
      if (alt && alt.t === 'text') {
        // Two rows can share a name (a new stack sign starts with two); every field needs a label of its own, or typing in one loses its place.
        const label = `${alt.label}: ${r.name.split(/[\n|]/)[0]}`;
        const n = (used.get(label) ?? 0) + 1;
        used.set(label, n);
        names.push({ ...alt, label: n > 1 ? `${label} (${n})` : label });
      }
    }
    const langFields = ['Second language', 'Language name', 'Goes', 'Set like', 'English line size', 'Lettering of the second language', 'Thickness of the second language'];
    const at = out.fields.reduce((n, v, i) => (langFields.includes(v.label) ? i : n), -1);
    if (names.length && at >= 0) out.fields.splice(at + 1, 0, ...names);
  }
  if (canGrow(d) && !guarded(d)) out.fields.push(
    { t: 'check', label: 'Grow the sign to fit what is put on it', value: !editsOf(d).fixed, set: (d, on) => withEdits(d, { fixed: !on }) },
  );
  if (guarded(d)) out.fields.push({ t: 'note', label: 'This sign follows TSRGD. Adding your own text, symbols or pictures turns TSRGD off for it.' });
  else if (unlockedUk(d)) out.fields.push({ t: 'note', label: 'Left TSRGD: this is marked as not a TSRGD sign and nothing is checked.' }, { t: 'action', label: 'Hold it to TSRGD again', run: lockStandard });
  return out;
}

function signPanelRaw(ctx: Ctx, d: Doc): SignPanel {
  const u = d.uk, s = d.us, type = typeOf(d);
  const out: SignPanel = { title: 'Sign', fields: [], rows: [] };
  const f = out.fields;
  const row = (key: string, small: string, name: string): Row => ({ key, small, name: name.trim() || 'Empty', remove: (d) => removePart(d, key) });

  if (d.picture) {
    const e = entryById(d.picture.id);
    out.title = e ? e[4].replace(/\n/g, ' ') : 'Library sign';
    const unit = d.country === 'uk' ? 'mm' : 'in';
    f.push({ t: 'num', label: 'Width', value: d.picture.width, unit, min: unit === 'in' ? 1 : 25, step: unit === 'in' ? 1 : 25, set: (d, width) => ({ ...d, picture: { ...d.picture!, width: Math.max(1, width) } }) });
    f.push({ t: 'note', label: 'Click a piece of the sign to move it, take it off or type over it.' });
    return out;
  }
  if (type === 'free') {
    const free = (d: Doc, c: Partial<Doc['free']>): Doc => ({ ...d, free: { ...d.free, ...c } });
    const unit = d.free.unit;
    const num = (label: string, key: 'w' | 'h' | 'borderW' | 'radius', min: number): Field => ({ t: 'num', label, value: d.free[key], unit, min, set: (d, v) => free(d, { [key]: Math.max(min, v) }) });
    out.title = 'Blank sign';
    f.push(num('Width', 'w', 1), num('Height', 'h', 1),
      { t: 'colour', label: framesOf(d).length ? 'Backing board' : 'Background', value: d.free.bg, options: [['', 'None'], ...SWATCHES], set: (d, bg) => free(d, { bg }) },
      num('Border width', 'borderW', 0), { t: 'colour', label: 'Border colour', value: d.free.border, options: SWATCHES, set: (d, border) => free(d, { border }) },
      num('Corner radius', 'radius', 0),
      { t: 'check', label: 'Grow the sign to fit what is put on it', value: d.free.grow !== false, set: (d, grow) => free(d, { grow }) },
      { t: 'action', label: 'Fit the sign to what is on it', run: fitToContents },
      { t: 'note', label: framesOf(d).length ? 'No rules apply to a blank sign. A backing board keeps at least 50 mm round the signs, as TSM Chapter 7 asks.' : 'No rules apply to a blank sign.' });
    return out;
  }
  if (type === 'official') {
    out.title = officialFor(u.official).name;
    f.push(...officialFields(ctx, d));
    return out;
  }
  f.push({ t: 'pick', label: 'Sign type', value: type, options: typeOptions(d), set: setType });
  if (type === 'custom') {
    f.push(
      { t: 'pick', label: 'Colours', value: d.custom.scheme, options: Object.entries(CUSTOM_SCHEMES).map(([k, v]) => [k, v.label] as const), set: (d, scheme) => ({ ...d, custom: { ...d.custom, scheme } }) },
      { t: 'pick', label: 'Letter height', value: String(d.custom.xh), options: X_HEIGHTS.map((v) => [String(v), `${v} mm`] as const), set: (d, v) => ({ ...d, custom: { ...d.custom, xh: Number(v) } }) },
      { t: 'pick', label: 'Line up', value: d.custom.align, options: [['centre', 'Centred'], ['start', 'To the edge']], set: (d, v) => ({ ...d, custom: { ...d.custom, align: v as 'start' | 'centre' } }) },
    );
    out.rowsTitle = 'Lines';
    out.rows = d.custom.lines.map((l, i) => row(`lines.${i}`, l.lang || String(i + 1), l.text));
    out.add = { label: 'Add a line', run: (d) => [{ ...d, custom: { ...d.custom, lines: [...d.custom.lines, { text: 'Text', font: 'noto-latin', size: 1, dir: 'ltr', lang: '' }] } }, `lines.${d.custom.lines.length}`] };
    return out;
  }
  if (d.country === 'uk') {
    const status = roadOf(u), rule = RULES[status];
    const walking = rule.xh[1] <= 60;
    if (u.type === 'lanes') f.push(laneLayout(d), { t: 'pick', label: 'Road type', value: status, options: signStatuses('lanes').map((k) => [k, roadLabel(k)] as const), set: (d, v) => { const road = v as UkStatus; const follow = (g: LaneGroup): LaneGroup => (g.status === d.uk.lanes.road ? { ...g, status: road } : g); return lane(d, { road, exit: follow(d.uk.lanes.exit), ahead: follow(d.uk.lanes.ahead) }); } });
    else if (u.type !== 'motorway') f.push({ t: 'pick', label: 'Road type', value: status, options: signStatuses(u.type).map((k) => [k, roadLabel(k)] as const), set: setRoad });
    f.push({ t: 'pick', label: 'Letter height', value: String(u.xh), options: [['0', `Recommended (${xHeightFor({ ...u, status })?.want ?? 100} mm)`], ...X_HEIGHTS.filter((v) => v >= rule.xh[0] && v <= rule.xh[1]).map((v) => [String(v), `${v} mm`] as const)], set: (d, v) => uk(d, { xh: Number(v) }) });
    f.push({ t: 'pick', label: 'Second language', value: u.lang, options: [['en', 'None'], ['cy', 'Welsh'], ['gd', 'Gaelic'], ['other', 'Another language']], set: (d, v) => uk(d, { lang: v as UkDoc['lang'] }) });
    if (u.lang === 'other') f.push(
      { t: 'text', label: 'Language name', value: u.second.label, set: (d, label) => uk(d, { second: { ...d.uk.second, label } }) },
      { t: 'pick', label: 'Goes', value: u.second.order, options: [['above', 'Above the English'], ['below', 'Below the English']], set: (d, v) => uk(d, { second: { ...d.uk.second, order: v as 'above' | 'below' } }) },
      { t: 'pick', label: 'Set like', value: u.second.style, options: [['welsh', 'Welsh'], ['gaelic', 'Gaelic']], set: (d, v) => uk(d, { second: { ...d.uk.second, style: v as 'welsh' | 'gaelic' } }) },
      { t: 'pick', label: 'Language sizes', value: u.second.size ?? 'equal', options: [['equal', 'Both the same size'], ['second', 'The second language one size larger'], ['english', 'English one size larger']], set: (d, v) => uk(d, { second: { ...d.uk.second, size: v as LanguageSizes } }) },
      { t: 'pick', label: 'Lettering of the second language', value: u.second.font ?? '', font: true, options: [['', 'Transport (matched)'], ...ctx.fonts.filter(([k]) => !FONT_NAMES[k])], set: (d, v) => uk(d, { second: { ...d.uk.second, font: v } }) },
    );
    if (u.lang === 'other' && u.second.font) f.push({ t: 'pick', label: 'Thickness of the second language', value: u.second.weight ?? 'match', options: [['match', 'Same as the English lettering'], ['own', "The font's own"]], set: (d, v) => uk(d, { second: { ...d.uk.second, weight: v as 'match' | 'own' } }) });
    if (!walking) f.push({ t: 'num', label: 'Road speed', value: u.speed, unit: 'mph', min: 20, max: 70, step: 5, set: (d, speed) => uk(d, { speed }) });
    if (status === 'cycle') f.push({ t: 'check', label: 'Tourist places only', value: u.brown, set: (d, brown) => uk(d, { brown }) });
    if (status === 'pedestrian') {
      const palette: Options = Object.values(UK).map((c) => [c.hex, c.name] as const);
      const walk = (d: Doc, c: Partial<UkDoc['walking']>) => uk(d, { walking: { ...d.uk.walking, ...c } });
      f.push({ t: 'colour', label: 'Background', value: u.walking.bg, options: palette, set: (d, bg) => walk(d, { bg }) }, { t: 'colour', label: 'Lettering', value: u.walking.fg, options: palette, set: (d, fg) => walk(d, { fg }) }, { t: 'check', label: 'Border', value: u.walking.border, set: (d, border) => walk(d, { border }) });
    }
    if (u.type === 'roundabout') {
      out.rowsTitle = 'Exits';
      out.rows = u.exits.map((x, i) => row(`exits.${i}`, sides(x.bearing), [first(x.names), x.route].filter(Boolean).join(' ')));
      if (u.exits.length < 5) out.add = { label: 'Add an exit', run: (d) => [uk(d, { exits: [...d.uk.exits, { ...arm('Town', 'B4301', status), bearing: freeBearing(d.uk.exits.map((x) => x.bearing)) }] }), `exits.${d.uk.exits.length}`] };
    } else if (u.type === 'junction') {
      out.rowsTitle = 'Places';
      out.rows = (['left', 'ahead', 'right'] as const).map((k) => ({ key: `junction.${k}`, small: k === 'ahead' ? 'Ahead' : k === 'left' ? 'Left' : 'Right', name: [first(u.junction[k].names), u.junction[k].route].filter(Boolean).join(' ') || 'Empty' }));
    } else if (u.type === 'stack') {
      f.push({ t: 'text', label: 'Junction name', value: u.junctionName, hint: 'Optional', set: (d, junctionName) => uk(d, { junctionName }) });
      out.rowsTitle = 'Directions';
      out.rows = u.rows.map((r, i) => row(`rows.${i}`, WHERE[r.angle] ?? `${r.angle}°`, [first(r.names), r.route].filter(Boolean).join(' ')));
      if (u.rows.length < 3) out.add = { label: 'Add a direction', run: (d) => [uk(d, { rows: [...d.uk.rows, { ...arm('Town', 'A40', status), angle: 0 }] }), `rows.${d.uk.rows.length}`] };
    } else if (u.type === 'flag') {
      f.push({ t: 'pick', label: 'Points', value: u.flag.dir, options: [['left', 'Left'], ['right', 'Right']], set: (d, v) => uk(d, { flag: { ...d.uk.flag, dir: v as 'left' | 'right' } }) },
        { t: 'text', label: 'Distance', value: u.flag.distance, hint: 'Optional', set: (d, distance) => uk(d, { flag: { ...d.uk.flag, distance } }) });
      out.rowsTitle = 'Place';
      out.rows = [{ key: 'flag', small: u.flag.dir === 'left' ? 'Left' : 'Right', name: [first(u.flag.names), u.flag.route].filter(Boolean).join(' ') || 'Empty' }];
    } else if (u.type === 'confirm') {
      out.rowsTitle = 'Places';
      out.rows = [{ key: 'confirm.route', small: 'Road', name: u.confirm.route || 'Empty' }, ...u.confirm.dests.map((v, i) => row(`confirm.dests.${i}`, v.miles ? `${v.miles} mi` : '', v.name))];
      out.add = { label: 'Add a place', run: (d) => [uk(d, { confirm: { ...d.uk.confirm, dests: [...d.uk.confirm.dests, { name: 'Town', alt: '', miles: '5' }] } }), `confirm.dests.${d.uk.confirm.dests.length}`] };
    } else if (u.type === 'motorway') {
      f.push({ t: 'pick', label: 'Exit side', value: u.motorway.arrow, options: [['left', 'Left'], ['right', 'Right']], set: (d, v) => uk(d, { motorway: { ...d.uk.motorway, arrow: v as 'left' | 'right' } }) });
      out.rowsTitle = 'On the sign';
      out.rows = [
        { key: 'motorway.arm', small: 'To', name: [first(u.motorway.arm.names), u.motorway.arm.route].filter(Boolean).join(' ') || 'Empty' },
        { key: 'motorway.junction', small: 'Exit', name: u.motorway.junction || 'Empty' },
        { key: 'motorway.distance', small: 'Miles', name: u.motorway.distance || 'Empty' },
      ];
    } else if (u.type === 'lanes') {
      const over = u.lanes.layout === 'over';
      if (u.lanes.layout !== 'split' && !over) f.push({ t: 'pick', label: 'Exit side', value: u.lanes.side, options: [['left', 'Left'], ['right', 'Right']], set: (d, v) => lane(d, { side: v as 'left' | 'right' }) });
      if (status === 'motorway' && !over) f.push({ t: 'text', label: 'Junction number', value: u.lanes.junction, hint: 'Optional', set: (d, junction) => lane(d, { junction }) });
      if (over) f.push(laneRoad(d), laneCount(d, 'ahead'));
      else f.push(u.lanes.layout === 'plain' ? laneMiles(d) : laneChevrons(d), laneRoad(d), laneCount(d, 'exit'), laneCount(d, 'ahead'));
      out.rowsTitle = over ? 'This face says' : 'Lanes go to';
      out.rows = (over ? ['ahead'] as const : ['exit', 'ahead'] as const).map((k) => ({ key: `lanes.${k}`, small: k === 'exit' ? (u.lanes.layout === 'split' ? 'Left' : 'Exit') : u.lanes.layout === 'split' ? 'Right' : over ? 'Face' : 'Ahead', name: [first(u.lanes[k].names), u.lanes[k].route].filter(Boolean).join(' ') || 'Empty' }));
    } else if (u.type === 'plate') {
      f.push({ t: 'text', label: 'Message', value: u.plate.lines, lines: true, set: (d, lines) => uk(d, { plate: { ...d.uk.plate, lines } }) });
    }
    if (u.type === 'roundabout' || u.type === 'junction') f.push({ t: 'pick', label: 'Road you are on', value: u.approach, options: APPROACH, set: (d, v) => uk(d, { approach: v as UkStatus }) });
    return out;
  }

  // United States
  if (s.type === 'guide') {
    f.push(
      { t: 'pick', label: 'Road', value: s.roadClass, options: [['freeway', 'Freeway'], ['expressway', 'Expressway']], set: (d, v) => us(d, { roadClass: v as UsDoc['roadClass'] }) },
      { t: 'pick', label: 'Junction', value: s.interchange, options: [['majorA', 'Major, category A'], ['majorB', 'Major, category B'], ['intermediate', 'Intermediate'], ['minor', 'Minor'], ['overhead', 'Overhead']], set: (d, v) => us(d, { interchange: v as UsDoc['interchange'] }) },
      { t: 'pick', label: 'Alphabet', value: s.series, options: SERIES, set: (d, v) => us(d, { series: v as UsDoc['series'] }) },
      bottomPick(d),
      { t: 'check', label: 'Exit plaque', value: s.exit.on, set: (d, on) => us(d, { exit: { ...d.us.exit, on } }) },
    );
    out.rowsTitle = 'Routes and places';
    out.rows = [...s.shields.map((v, i) => row(`shields.${i}`, 'Route', v.number)), ...lines(s.dests).map((v, i) => row(`dests.${i}`, 'Place', v))];
    out.add = { label: 'Add a place', run: (d) => [us(d, { dests: [...lines(d.us.dests), 'Town'].join('\n') }), `dests.${lines(d.us.dests).length}`] };
    if (s.shields.length < 3) f.push({ t: 'action', label: 'Add a route shield', run: (d) => us(d, { shields: [...d.us.shields, { kind: 'us', number: '40', dir: 'WEST' }] }) });
  } else if (s.type === 'conventional') {
    out.rowsTitle = 'Places';
    out.rows = s.lines.map((l, i) => row(`lines.${i}`, l.distance ? `${l.distance} mi` : '', l.name));
    if (s.lines.length < 3) out.add = { label: 'Add a place', run: (d) => [us(d, { lines: [...d.us.lines, { name: 'Town', distance: '3', arrow: 'up' }] }), `lines.${d.us.lines.length}`] };
  } else {
    const key = s.type === 'street' ? 'street' : s.type === 'marker' ? 'marker' : s.type === 'speed' ? 'speed' : 'word';
    out.rowsTitle = 'On the sign';
    out.rows = [{ key, small: '', name: s.type === 'street' ? `${s.street.name} ${s.street.suffix}` : s.type === 'marker' ? s.marker.number : s.type === 'speed' ? `${s.speed.value} mph` : first(s.word.text) }];
  }
  return out;
}

/** A change of road takes the directions that were on the old one with it. */
function setRoad(d: Doc, v: string): Doc {
  const next = v as UkStatus, u = d.uk;
  const follow = <T extends Arm>(a: T): T => (a.status === u.status ? { ...a, status: next } : a);
  const { ahead, left, right } = u.junction;
  return uk(d, { status: next, rows: u.rows.map(follow), exits: u.exits.map(follow), flag: follow(u.flag), junction: { ahead: follow(ahead), left: follow(left), right: follow(right) } });
}
const freeBearing = (used: number[]) => [45, -45, 90, -90, 135, -135, 0].find((b) => used.every((u) => Math.abs(u - b) >= 30)) ?? 45;

import { UK, US, type UkStatus } from './colors';
import type { FontId } from './fonts';
import type { Node } from './scene';
import type { LanguageSizes } from './sizes';

export interface Arm {
  names: string; alt: string; route: string; status: UkStatus; bracket: boolean;
  /** Cycle route numbers sit on a red patch (national) or a blue one (regional). */
  network?: 'national' | 'regional';
  /** Lettering of this direction only; the standard one when empty. Not allowed under the strict lock. */
  font?: string;
}
export const arm = (names = '', route = '', status: UkStatus = 'primary', alt = '', bracket = false): Arm => ({ names, route, status, alt, bracket });

export type UkType = 'stack' | 'junction' | 'roundabout' | 'flag' | 'confirm' | 'motorway' | 'lanes' | 'plate' | 'official' | 'custom' | 'free';
export type UsType = 'guide' | 'conventional' | 'street' | 'marker' | 'speed' | 'regulatory' | 'warning' | 'custom' | 'free';
export type Lang = 'en' | 'cy' | 'gd' | 'other';

/** A second language of the user's own: which goes on top, how pairs are set apart, and its lettering. */
export interface SecondLanguage {
  label: string;
  order: 'above' | 'below';
  /** 'welsh': one colour, 4 sw between pairs. 'gaelic': contrasting colour, 2 sw between pairs. */
  style: 'welsh' | 'gaelic';
  /** Empty for the automatic colour. */
  colour: string;
  /** Empty for the sign's own alphabet, else the key of a loaded font. */
  font: string;
  /** Both languages the same size (the default), or one a single step larger: the larger one is named. */
  size?: LanguageSizes;
  /** 'own': the font's strokes as drawn. Empty or 'match': thickened to 90% of the English lettering's strokes when the font is thinner. */
  weight?: 'own' | 'match';
}
export const DEFAULT_SECOND: SecondLanguage = { label: 'Second language', order: 'above', style: 'welsh', colour: '', font: '' };

/** The road a sign's background follows: fixed for motorway signs, its own choice on a lane sign. */
export const roadOf = (doc: Pick<UkDoc, 'type' | 'status' | 'lanes'>): UkStatus => (doc.type === 'motorway' ? 'motorway' : doc.type === 'lanes' ? doc.lanes.road : doc.status);

export interface Overrides { bg?: string; fg?: string; border?: string; font?: 'transport-medium' | 'transport-heavy'; borderSw?: number; wordSw?: number }

/** A sign from the official artwork and what hangs under it. */
export interface OfficialDoc {
  /** Library id, or a diagram number. */
  id: string;
  /** Height (shaped signs) or width in mm; 0 for the usual size. */
  size: number;
  /** Plate x-height; 0 to match the sign. */
  xh: number;
  /** Which permitted warning legend, -1 for no plate; and which of its alternative words. */
  plate: number;
  word: number;
  /** Which permitted set of plate paragraphs under a round sign, as "8,3". */
  circle: string;
  arrow: '' | 'left' | 'right' | 'both';
  distance: string;
  height: string;
  days: string;
  times: string;
  ice: 'ice' | 'snow';
  classes: string[];
  /** Diagram numbers of second plates. */
  extra: string[];
  /** The user's own plate wording, used only in free mode. */
  own: string;
  /** Wording the user has typed over the sign's own, by block number, used only in free mode. */
  words?: Record<string, string>;
  /** Where each block of wording sits in its room, by block number: the left edge, the middle or the right edge. */
  align?: Record<string, 'l' | 'c' | 'r'>;
  /** Lettering of the plate wording; the standard one when empty. Free edit only. */
  font?: string;
  /** Lanes drawn on the main road of the lane-join diagrams 873 and 874; the drawing's own two when empty (TSRGD Sch 11 Part 5 para 6, see lane-join.ts). */
  lanes?: number;
  /** Chevrons on the board of diagram 515, three when empty, and whether they point to the right (TSRGD Sch 2 Pt 6 item 3). */
  chevrons?: number;
  right?: boolean;
}
export const DEFAULT_OFFICIAL: OfficialDoc = {
  id: '545', size: 0, xh: 0, plate: 0, word: 0, circle: '', arrow: '', distance: '400 yds', height: '16′6″ (5.0 m)',
  days: 'Mon - Sat', times: '8 am - 6 pm', ice: 'ice', classes: ['buses'], extra: [], own: '',
};

/**
 * A dedicated lane sign (TSM Ch7 section 6): at a lane drop with the chevron marking (S12-5-6 type A),
 * before it (S12-5-4), or where the road splits in two (S12-5-6 type B).
 */
export interface LaneDoc {
  /** 'over' is the gantry face of TSM 9.1.4: a bar under the legend and a downward arrow over each lane. */
  layout: 'wedge' | 'plain' | 'split' | 'over';
  /** The road the sign is on, which sets its background. */
  road: UkStatus;
  /** The side that leaves. A split has no side. */
  side: 'left' | 'right';
  /** The lanes that leave (the left branch of a split) and the ones that carry on (the right branch). */
  exit: LaneGroup;
  ahead: LaneGroup;
  junction: string;
  /** Miles to the junction, only on the sign before it. */
  distance: string;
  chevrons: 'auto' | 'low' | 'raised';
  /** The width of one road lane in millimetres. When set, no lane on the sign is narrower than this, so the sign is as wide as the road under it (TSM 9.1.4). Empty or 0 keeps the lanes as narrow as the lettering and arrows allow. */
  laneWidth?: number;
}
export interface LaneGroup extends Arm {
  lanes: number;
  /** Where the road number goes: on its own line, ranged left or right, or right of the last name. */
  place: 'own' | 'right' | 'beside';
}

export interface UkDoc {
  country: 'uk';
  type: UkType;
  status: UkStatus;
  xh: number;
  speed: number;
  lang: Lang;
  second: SecondLanguage;
  junctionName: string;
  rows: (Arm & { angle: number })[];
  junction: { ahead: Arm; left: Arm; right: Arm };
  exits: (Arm & { bearing: number })[];
  approach: UkStatus;
  sideLegend: 'below' | 'above';
  flag: Arm & { dir: 'left' | 'right'; distance: string };
  confirm: { route: string; dests: { name: string; alt: string; miles: string; font?: string }[] };
  motorway: { junction: string; arm: Arm; distance: string; arrow: 'left' | 'right' };
  lanes: LaneDoc;
  plate: { lines: string; alt: string; font?: string };
  official: OfficialDoc;
  /** Pedestrian signs may use any contrasting colours and may leave off the border. */
  walking: { bg: string; fg: string; border: boolean };
  /** Cycle signs showing only tourist places may be brown. */
  brown: boolean;
  override: Overrides;
  /** Lettering chosen for parts that are not a direction of their own, by editor field. Free edit only. */
  fonts?: Record<string, string>;
}

export type Interchange = 'majorA' | 'majorB' | 'overhead' | 'intermediate' | 'minor';
export type ShieldKind = 'interstate' | 'us' | 'state';
export type ArrowDir = 'left' | 'up-left' | 'up' | 'up-right' | 'right' | 'down';

export interface UsDoc {
  country: 'us';
  type: UsType;
  roadClass: 'freeway' | 'expressway';
  interchange: Interchange;
  series: FontId;
  shields: { kind: ShieldKind; number: string; dir: string; font?: string }[];
  dests: string;
  bottom: 'distance' | 'arrow' | 'exitonly' | 'none';
  distance: string;
  arrow: ArrowDir;
  exit: { on: boolean; number: string; side: 'right' | 'left' };
  lines: { name: string; distance: string; arrow: 'left' | 'up' | 'right'; font?: string }[];
  street: { name: string; suffix: string; block: string };
  marker: { kind: ShieldKind; number: string; dir: string; arrow: ArrowDir | 'none' };
  speed: { value: string; size: string };
  word: { text: string; size: number };
  override: { capHeight?: number; bg?: string; fg?: string };
  /** Lettering chosen for single parts, by editor field. Free edit only. */
  fonts?: Record<string, string>;
}

export interface CustomLine { text: string; font: string; size: number; dir: 'ltr' | 'rtl'; lang: string }
export interface CustomDoc {
  lines: CustomLine[];
  scheme: string;
  align: 'start' | 'centre';
  /** x-height (or the script's equivalent body height) in mm. */
  xh: number;
}

export type FreeShape = 'rect' | 'ellipse' | 'triangle' | 'diamond' | 'octagon' | 'arrow';

/**
 * What the user has changed on top of what the standard draws, in the sign's own design units.
 * Every entry is reported by the rule check, which offers to undo it.
 */
export interface Edits {
  moves: Record<string, [number, number]>;
  hidden: string[];
  added: FreeItem[];
  /** Extra thickness around the lettering of a part; an empty colour means the lettering's own. */
  stroke: Record<string, { w: number; colour: string }>;
  /** Colours changed on a piece of a drawing: for each part, the colour it was drawn in and the one to use instead. */
  colours?: Record<string, Record<string, string>>;
  /** Parts made larger or smaller about their own middle. */
  scale?: Record<string, number>;
  /** Parts from the bottom layer to the top, once the user has changed which sits on which. */
  order?: string[];
  /** Parts that cannot be picked or moved on the sign. */
  locked?: string[];
  /** Parts that are picked together. */
  groups?: string[][];
  /** Names the user has given to layers. */
  names?: Record<string, string>;
  /** Room added round a built sign (in stroke widths) to hold things put past its edge. */
  pad?: { l: number; t: number; r: number; b: number };
  /** Set when the sign must stay the size it is, however far things are put past its edge. */
  fixed?: boolean;
}
export const noEdits = (): Edits => ({ moves: {}, hidden: [], added: [], stroke: {} });
export interface FreeItem {
  id: string;
  kind: 'text' | 'shape' | 'sign' | 'arrow' | 'symbol' | 'copy' | 'image' | 'frame';
  /** The board (a frame) this item sits on. Without one it sits on the backing board, the design itself. */
  parent?: string;
  /** A copy of a piece of a sign: its drawing one unit wide, about the middle. */
  art?: Node[];
  /** Which library arrow or route symbol. */
  glyph?: string;
  /** Centre of the item. */
  x: number;
  y: number;
  /** Size; for text, h is the capital height. */
  w: number;
  h: number;
  rot: number;
  fill: string;
  stroke: string;
  strokeW: number;
  radius: number;
  text: string;
  font: string;
  align: 'left' | 'centre' | 'right';
  /** Line spacing as a multiple of the usual (1), and added space between letters as a fraction of the capital height. */
  lead?: number;
  track?: number;
  /** For lettering in a loaded font: 'match' thickens the strokes to 90% of those of the Transport alphabet at the same height. */
  weight?: 'own' | 'match';
  /** Mirrored across or down, for arrows, symbols and shapes. */
  flipX?: boolean;
  flipY?: boolean;
  shape: FreeShape;
  /** Library id of an official sign. */
  sign: string;
  /** A picture the user added, as a data address. */
  src?: string;
}
/** A design with no rules. Lengths are in `unit`. */
export interface FreeDoc { w: number; h: number; unit: 'mm' | 'in'; bg: string; border: string; borderW: number; radius: number; items: FreeItem[]; /** Whether the sign grows when something is put past its edge. On unless it says false. */ grow?: boolean }

export interface Doc {
  country: 'uk' | 'us'; uk: UkDoc; us: UsDoc; custom: CustomDoc; free: FreeDoc; edits?: Edits;
  /** A library picture opened on its own: its id and width (mm in the UK, inches in the US). */
  picture?: { id: string; width: number };
  /** The maker chose to leave the standard for this sign: nothing is held to TSRGD, and it is marked as not one. */
  unlocked?: boolean;
}

export const DEFAULT_UK: UkDoc = {
  country: 'uk',
  type: 'roundabout',
  status: 'nonprimary',
  xh: 0,
  speed: 50,
  lang: 'en',
  second: DEFAULT_SECOND,
  junctionName: '',
  rows: [
    { ...arm('DESTINATION', 'A0000', 'nonprimary'), angle: 0 },
    { ...arm('DESTINATION', 'A0000', 'nonprimary'), angle: -90 },
    { ...arm('DESTINATION', 'B0000', 'nonprimary'), angle: 90 },
  ],
  junction: {
    ahead: arm('DESTINATION', 'A0000', 'nonprimary'),
    left: arm('DESTINATION', 'A0000', 'nonprimary'),
    right: arm('DESTINATION', 'B0000', 'nonprimary'),
  },
  approach: 'nonprimary',
  exits: [
    { ...arm('DESTINATION', 'A0000', 'nonprimary'), bearing: -90 },
    { ...arm('DESTINATION', 'A0000', 'nonprimary'), bearing: 0 },
    { ...arm('DESTINATION', 'B0000', 'nonprimary'), bearing: 90 },
  ],
  sideLegend: 'below',
  flag: { ...arm('DESTINATION', 'A0000', 'nonprimary'), dir: 'left', distance: '' },
  confirm: {
    route: 'A0000',
    dests: [
      { name: 'DESTINATION', alt: '', miles: '3' },
      { name: 'DESTINATION', alt: '', miles: '7' },
    ],
  },
  motorway: { junction: '25', arm: arm('DESTINATION', 'A0000', 'motorway'), distance: '½', arrow: 'left' },
  lanes: {
    layout: 'wedge', road: 'motorway', side: 'left', junction: '9', distance: '½', chevrons: 'auto',
    exit: { ...arm('DESTINATION\nDESTINATION\nDESTINATION', 'A0000', 'motorway'), lanes: 1, place: 'own' },
    ahead: { ...arm('DESTINATION\nDESTINATION\nDESTINATION', 'M0000', 'motorway'), lanes: 2, place: 'beside' },
  },
  plate: { lines: 'Unsuitable for\nheavy goods vehicles', alt: 'Anaddas i\ngerbydau nwyddau trwm' },
  official: DEFAULT_OFFICIAL,
  walking: { bg: UK.black.hex, fg: UK.yellow.hex, border: true },
  brown: false,
  override: {},
};

export const DEFAULT_US: UsDoc = {
  country: 'us',
  type: 'guide',
  roadClass: 'freeway',
  interchange: 'intermediate',
  series: 'fhwa-em',
  shields: [{ kind: 'interstate', number: '95', dir: 'NORTH' }],
  dests: 'DESTINATION\nDESTINATION',
  bottom: 'arrow',
  distance: '1 MILE',
  arrow: 'up-right',
  exit: { on: true, number: '43B', side: 'right' },
  lines: [
    { name: 'DESTINATION', distance: '12', arrow: 'left' },
    { name: 'DESTINATION', distance: '5', arrow: 'right' },
  ],
  street: { name: 'Maple', suffix: 'Ave', block: '400' },
  marker: { kind: 'us', number: '50', dir: 'EAST', arrow: 'right' },
  speed: { value: '45', size: '30x36' },
  word: { text: 'ROAD\nWORK\nAHEAD', size: 36 },
  override: {},
};

export const DEFAULT_CUSTOM: CustomDoc = {
  lines: [
    { text: 'مطار', font: 'noto-arabic', size: 1, dir: 'rtl', lang: 'ar' },
    { text: 'Аэропорт', font: 'noto-cyrillic', size: 1, dir: 'ltr', lang: 'ru' },
    { text: '机场', font: 'noto-sc', size: 1, dir: 'ltr', lang: 'zh' },
    { text: 'Airport', font: 'transport-medium', size: 1, dir: 'ltr', lang: 'en' },
  ],
  scheme: 'uk-motorway',
  align: 'centre',
  xh: 150,
};

/** A free design to start from: a panel with a line of text and an arrow, in millimetres or inches. */
export function freeStart(unit: 'mm' | 'in' = 'mm'): FreeDoc {
  const inch = unit === 'in';
  const item = { rot: 0, fill: UK.white.hex, stroke: '', strokeW: 0, radius: 0, text: '', font: 'transport-medium', align: 'centre' as const, shape: 'rect' as const, sign: '', x: inch ? 24 : 600 };
  return {
    w: inch ? 48 : 1200, h: inch ? 30 : 750, unit, bg: inch ? US.green.hex : UK.blue.hex, border: UK.white.hex, borderW: inch ? 1 : 30, radius: inch ? 3 : 75,
    items: [
      { ...item, id: 'start-text', kind: 'text', text: 'Your sign', font: inch ? 'fhwa-em' : 'transport-medium', y: inch ? 10 : 270, w: 0, h: inch ? 6 : 140 },
      { ...item, id: 'start-arrow', kind: 'shape', shape: 'arrow', y: inch ? 21 : 530, w: inch ? 16 : 420, h: inch ? 7 : 190 },
    ],
  };
}

export const defaultDoc = (): Doc => structuredClone({ country: 'uk', uk: DEFAULT_UK, us: DEFAULT_US, custom: DEFAULT_CUSTOM, free: freeStart() });

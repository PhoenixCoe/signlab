import type { UkStatus } from './colors';
import type { FontId } from './fonts';

export interface Arm { names: string; alt: string; route: string; status: UkStatus; bracket: boolean }
export const arm = (names = '', route = '', status: UkStatus = 'primary', alt = '', bracket = false): Arm => ({ names, route, status, alt, bracket });

export type UkType = 'stack' | 'junction' | 'roundabout' | 'flag' | 'confirm' | 'motorway' | 'plate' | 'custom';
export type UsType = 'guide' | 'conventional' | 'street' | 'marker' | 'speed' | 'regulatory' | 'warning' | 'custom';
export type Lang = 'en' | 'cy' | 'gd';

export interface Overrides { bg?: string; fg?: string; border?: string; font?: 'transport-medium' | 'transport-heavy'; borderSw?: number; wordSw?: number }

export interface UkDoc {
  country: 'uk';
  type: UkType;
  status: UkStatus;
  xh: number;
  speed: number;
  lang: Lang;
  junctionName: string;
  distance: string;
  rows: (Arm & { angle: number })[];
  junction: { ahead: Arm; left: Arm; right: Arm };
  exits: (Arm & { bearing: number })[];
  approach: UkStatus;
  sideLegend: 'below' | 'above';
  flag: Arm & { dir: 'left' | 'right'; distance: string };
  confirm: { route: string; dests: { name: string; alt: string; miles: string }[] };
  motorway: { junction: string; arm: Arm; distance: string; arrow: 'none' | 'left' | 'right' };
  plate: { lines: string; alt: string };
  override: Overrides;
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
  shields: { kind: ShieldKind; number: string; dir: string }[];
  dests: string;
  bottom: 'distance' | 'arrow' | 'exitonly' | 'none';
  distance: string;
  arrow: ArrowDir;
  exit: { on: boolean; number: string; side: 'right' | 'left' };
  lines: { name: string; distance: string; arrow: 'left' | 'up' | 'right' }[];
  street: { name: string; suffix: string; block: string };
  marker: { kind: ShieldKind; number: string; dir: string; arrow: ArrowDir | 'none' };
  speed: { value: string; size: string };
  word: { text: string; size: number };
  override: { capHeight?: number; bg?: string; fg?: string };
}

export interface CustomLine { text: string; font: string; size: number; dir: 'ltr' | 'rtl'; lang: string }
export interface CustomDoc {
  lines: CustomLine[];
  scheme: string;
  align: 'start' | 'centre';
  /** x-height (or the script's equivalent body height) in mm. */
  xh: number;
}

export interface Doc { country: 'uk' | 'us'; uk: UkDoc; us: UsDoc; custom: CustomDoc }

export const DEFAULT_UK: UkDoc = {
  country: 'uk',
  type: 'roundabout',
  status: 'primary',
  xh: 150,
  speed: 50,
  lang: 'cy',
  junctionName: '',
  distance: '',
  rows: [
    { ...arm('Newport', 'A48', 'primary', 'Casnewydd'), angle: 0 },
    { ...arm('Cardiff', 'A4232', 'primary', 'Caerdydd'), angle: -90 },
    { ...arm('Barry', 'A4050', 'nonprimary', 'Y Barri'), angle: 90 },
  ],
  junction: {
    ahead: arm('Aberystwyth', 'A487', 'primary', ''),
    left: arm('Cardigan', 'A487', 'primary', 'Aberteifi'),
    right: arm('Lampeter', 'A482', 'nonprimary', 'Llanbedr Pont Steffan'),
  },
  approach: 'primary',
  exits: [
    { ...arm('Wrexham', 'A483', 'primary', 'Wrecsam'), bearing: -90 },
    { ...arm('Shrewsbury', 'A5', 'primary', 'Amwythig'), bearing: 0 },
    { ...arm('Chirk', 'B5070', 'nonprimary', 'Y Waun'), bearing: 90 },
  ],
  sideLegend: 'below',
  flag: { ...arm('Caernarfon', 'A487', 'primary', ''), dir: 'left', distance: '' },
  confirm: {
    route: 'A470',
    dests: [
      { name: 'Builth Wells', alt: 'Llanfair-ym-Muallt', miles: '12' },
      { name: 'Brecon', alt: 'Aberhonddu', miles: '27' },
    ],
  },
  motorway: { junction: '24', arm: arm('Nottingham\nLoughborough', 'A453', 'primary'), distance: '1', arrow: 'none' },
  plate: { lines: 'Unsuitable for\nheavy goods vehicles', alt: 'Anaddas i\ngerbydau nwyddau trwm' },
  override: {},
};

export const DEFAULT_US: UsDoc = {
  country: 'us',
  type: 'guide',
  roadClass: 'freeway',
  interchange: 'intermediate',
  series: 'fhwa-em',
  shields: [{ kind: 'interstate', number: '95', dir: 'NORTH' }],
  dests: 'Baltimore\nPhiladelphia',
  bottom: 'arrow',
  distance: '1 MILE',
  arrow: 'up-right',
  exit: { on: true, number: '43B', side: 'right' },
  lines: [
    { name: 'Springfield', distance: '12', arrow: 'left' },
    { name: 'Franklin', distance: '5', arrow: 'right' },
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
    { text: 'Аэропорт', font: 'noto', size: 1, dir: 'ltr', lang: 'ru' },
    { text: '機場', font: 'noto-sc', size: 1, dir: 'ltr', lang: 'zh' },
    { text: 'Airport', font: 'transport-medium', size: 1, dir: 'ltr', lang: 'en' },
  ],
  scheme: 'uk-motorway',
  align: 'centre',
  xh: 150,
};

export const defaultDoc = (): Doc => structuredClone({ country: 'uk', uk: DEFAULT_UK, us: DEFAULT_US, custom: DEFAULT_CUSTOM });

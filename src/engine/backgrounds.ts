/**
 * What TSRGD 2016 Schedule 12 allows on each direction-sign background: letter heights (Part 2),
 * road numbers (Part 3 item 4), route symbols (Part 6) and the panels one sign may carry (Part 9).
 */
import { UK_SCHEMES, type UkStatus } from './colors';
import { roadOf, type Arm, type UkDoc, type UkType } from './model';
import type { SymbolId } from './symbols';

export interface Rule {
  /** Permitted x-height in mm. */
  xh: [number, number];
  /** The sign shows only this kind of destination, so every direction takes its background. */
  only: boolean;
  /** Whether route numbers may be shown. */
  routes: boolean;
  symbol?: SymbolId;
  ref: string;
}

const part2 = (item: number) => `TSRGD 2016 Sch 12 Part 2 item ${item}`;
export const RULES: Record<UkStatus, Rule> = {
  motorway: { xh: [100, 400], only: false, routes: true, ref: part2(1) },
  primary: { xh: [50, 300], only: false, routes: true, ref: part2(2) },
  nonprimary: { xh: [50, 300], only: false, routes: true, ref: part2(3) },
  local: { xh: [50, 300], only: false, routes: true, ref: part2(3) },
  parking: { xh: [50, 400], only: true, routes: false, symbol: 'parking', ref: part2(4) },
  tourist: { xh: [50, 400], only: true, routes: false, ref: part2(5) },
  mod: { xh: [50, 300], only: true, routes: false, ref: part2(6) },
  goods: { xh: [50, 400], only: true, routes: true, symbol: 'lorry', ref: part2(7) },
  cycle: { xh: [25, 60], only: true, routes: true, symbol: 'cycle', ref: part2(8) },
  pedestrian: { xh: [25, 60], only: true, routes: false, symbol: 'walker', ref: part2(9) },
  temporary: { xh: [50, 400], only: true, routes: true, ref: 'TSM Ch8' },
};

const ROADS: UkStatus[] = ['motorway', 'primary', 'nonprimary', 'local'];
const MAPS: UkStatus[] = [...ROADS, 'tourist', 'parking', 'goods', 'mod', 'temporary'];

/** The backgrounds each kind of sign may have. Cycle and pedestrian signs cannot use route symbols. */
export function signStatuses(type: UkType): UkStatus[] {
  if (type === 'stack' || type === 'flag') return [...MAPS, 'cycle', 'pedestrian'];
  if (type === 'confirm') return ROADS;
  if (type === 'motorway') return ['motorway'];
  if (type === 'lanes') return ROADS;
  return MAPS;
}

/** The backgrounds one direction may have on a sign: the sign's own, or a panel Part 9 provides. */
export function armStatuses(sign: UkStatus): UkStatus[] {
  if (sign === 'goods') return ['goods', 'motorway', 'primary']; // the road class only changes the number's patch
  if (RULES[sign].only) return [sign];
  const panels: UkStatus[] = sign === 'motorway' ? ['primary', 'nonprimary', 'tourist', 'goods', 'mod']
    : sign === 'primary' ? ['motorway', 'nonprimary', 'local', 'tourist', 'goods', 'mod', 'cycle']
      : ['motorway', 'primary', sign === 'local' ? 'nonprimary' : 'local', 'tourist', 'goods', 'mod', 'cycle'];
  return [sign, ...panels];
}

/** The sign as the law allows it: a background, letter height and legends that go together. */
export function permit(doc: UkDoc): UkDoc {
  const allowed = signStatuses(doc.type);
  const road = roadOf(doc);
  const status = allowed.includes(road) ? road : allowed.includes('nonprimary') ? 'nonprimary' : allowed[0];
  const [low, high] = RULES[status].xh;
  const xh = doc.xh ? Math.min(high, Math.max(low, doc.xh)) : 0;
  const fit = <T extends Arm>(a: T): T => {
    const own = armStatuses(status).includes(a.status) ? a.status : status;
    return { ...a, status: own, route: RULES[own].routes ? a.route : '', font: undefined };
  };
  const { ahead, left, right } = doc.junction;
  return {
    ...doc, status, xh,
    rows: doc.rows.map(fit),
    junction: { ahead: fit(ahead), left: fit(left), right: fit(right) },
    exits: doc.exits.map(fit),
    flag: fit(doc.flag),
    motorway: { ...doc.motorway, arm: { ...doc.motorway.arm, font: undefined } },
    lanes: { ...doc.lanes, road: doc.type === 'lanes' ? status : doc.lanes.road, junction: status === 'motorway' ? doc.lanes.junction : '', exit: fit(doc.lanes.exit), ahead: fit(doc.lanes.ahead) },
    confirm: { ...doc.confirm, dests: doc.confirm.dests.map((d) => ({ ...d, font: undefined })) },
    plate: { ...doc.plate, font: undefined },
    fonts: {},
    official: { ...doc.official, font: undefined },
  };
}

export const roadLabel = (status: UkStatus) => UK_SCHEMES[status].label;

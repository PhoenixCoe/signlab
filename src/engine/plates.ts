/** The wording of the plates the law permits under warning and round signs, broken into lines. */
import permits from '../data/permits.json';
import type { OfficialDoc } from './model';

export interface WarnOption { words: string[]; distance: 'no' | 'yes' | 'optional'; arrow: 'no' | 'optional' | 'required' | 'optional-or-both'; safe?: boolean }
export const WARNING = permits.warning as unknown as Record<string, WarnOption[]>;
export const CIRCLE = permits.circle as unknown as Record<string, { sizes: number[]; plates: number[][] }>;
export const EXTRA = permits.extra as unknown as Record<string, string[]>;

export interface PlateText {
  /** Groups of lines; a small gap separates one group from the next. */
  groups: string[][];
  arrow: '' | 'left' | 'right' | 'both';
}

/** Line breaks as the official plate artwork sets them. */
const BREAKS: Record<string, string[]> = {
  'Adverse camber': ['Adverse', 'camber'], 'Keep in low gear': ['Keep in', 'low gear'],
  'Oncoming vehicles in middle of road': ['Oncoming', 'vehicles', 'in middle', 'of road'],
  'Single file traffic': ['Single file', 'traffic'], 'Single track road': ['Single track', 'road'],
  'Low gear now': ['Low gear', 'now'], 'No footway': ['No footway'], 'Wide vehicles': ['Wide', 'vehicles'],
  'Tractors turning': ['Tractors', 'turning'], 'Horse drawn vehicles and animals': ['Horse drawn', 'vehicles', 'and animals'],
  'Road liable to flooding': ['Road', 'liable to', 'flooding'], 'Soft verges': ['Soft', 'verges'],
  'Disabled children': ['Disabled', 'children'], 'Blind children': ['Blind', 'children'], 'Deaf children': ['Deaf', 'children'],
  'Disabled people': ['Disabled', 'people'], 'Blind people': ['Blind', 'people'], 'Cycle crossing': ['Cycle', 'crossing'],
  'Cycles crossing': ['Cycles', 'crossing'], 'Queues likely': ['Queues', 'likely'], 'Queues likely on slip road': ['Queues likely', 'on slip road'],
  'Ambulance station': ['Ambulance', 'station'], 'Blind summit': ['Blind', 'summit'], 'Concealed access': ['Concealed', 'access'],
  'Fire station': ['Fire', 'station'], 'Hidden dip': ['Hidden', 'dip'], 'Pedestrians crossing': ['Pedestrians', 'crossing'],
  'Pedestrians and cyclists crossing': ['Pedestrians', 'and cyclists', 'crossing'], 'Rising bollards': ['Rising', 'bollards'],
};

export const DISTANCE = /^(\d+[½¼¾⅓⅔]?|[½¼¾⅓⅔]) (yds|yards|mile|miles)$/;

export function warningLabel(o: WarnOption): string {
  const words = o.words.length > 1 ? `${o.words[0]} …` : o.words[0] ?? '';
  if (o.safe) return o.distance === 'no' ? 'Safe height' : 'Safe height with distance';
  return [words, o.distance === 'yes' ? (words ? '+ distance' : 'A distance') : '', !words && o.distance === 'no' ? 'An arrow' : ''].filter(Boolean).join(' ');
}

export function warningPlate(code: string, o: OfficialDoc): PlateText | null {
  const option = WARNING[code]?.[o.plate];
  if (!option) return null;
  const chosen = option.words[Math.min(o.word, option.words.length - 1)] ?? '';
  const distance = option.distance === 'no' ? '' : o.distance.trim();
  const arrow = option.arrow === 'no' ? '' : option.arrow === 'required' ? o.arrow || 'left' : o.arrow === 'both' && option.arrow !== 'optional-or-both' ? '' : o.arrow;
  let lines: string[];
  if (option.safe) lines = ['Safe height', o.height, ...(distance ? [distance] : [])];
  else if (chosen === 'For') lines = ['For', distance];
  else if (chosen.endsWith(' for')) {
    const stem = chosen.slice(0, -4);
    lines = [...(BREAKS[stem] ?? [stem]), `for ${distance}`];
  } else lines = [...(chosen ? BREAKS[chosen] ?? [chosen] : []), ...(distance ? [distance] : [])];
  return { groups: [lines.filter((l) => l.trim())], arrow };
}

export const CLASSES_3 = ['buses', 'local buses', 'taxis', 'cycles', 'authorised vehicles'];
export const CLASSES_11 = ['trams', 'buses', 'local buses', 'cycles', 'buses and cycles', 'local buses and cycles'];
export const CLASSES_15 = ['buses', 'local buses', 'taxis', 'permit holders', 'for access', 'for loading', 'for access to off-street premises'];

export const PARAGRAPH: Record<number, string> = {
  1: 'One way', 2: 'Dual carriageway', 3: 'Except (vehicles)', 4: 'For a distance', 5: 'End', 6: 'Ice or Snowdrifts',
  7: 'Ice or Snowdrifts for a distance', 8: 'Times', 9: 'Give way to oncoming vehicles', 10: 'Give way … for a distance',
  11: 'Except (trams, buses, cycles)', 12: 'Play Street except for access', 13: 'Play Street with times', 14: 'No vehicles',
  15: 'Except (access, loading …)', 16: 'No explosives', 17: 'and authorised vehicles',
};
export const comboLabel = (set: number[]) => set.map((p) => PARAGRAPH[p]).join(' + ');

/** "a, b and c" set one or two to a line. */
function listLines(lead: string, items: string[]): string[] {
  if (!items.length) return [lead];
  const parts = items.map((t, i) => (i === items.length - 1 ? (i ? `and ${t}` : t) : i === items.length - 2 ? t : `${t},`));
  const lines = [lead];
  for (const p of parts) {
    const last = lines[lines.length - 1];
    if (lines.length > 1 && last.length + p.length < 16) lines[lines.length - 1] = `${last} ${p}`;
    else lines.push(p);
  }
  return lines;
}

/** The classes a paragraph may name; "buses" and "local buses" are never used together. */
export function chosenClasses(paragraph: number, classes: string[]): string[] {
  const allowed = paragraph === 3 ? CLASSES_3 : paragraph === 11 ? CLASSES_11 : CLASSES_15;
  let list = allowed.filter((c) => classes.includes(c));
  if (list.includes('buses') && list.includes('local buses')) list = list.filter((c) => c !== 'local buses');
  if (paragraph === 11) return list.slice(0, 1);
  if (paragraph === 15) {
    const way = list.filter((c) => c.startsWith('for '));
    list = [...list.filter((c) => !c.startsWith('for ')), ...way.slice(0, 1)];
  }
  return list;
}

export function circlePlate(o: OfficialDoc): PlateText | null {
  if (!o.circle) return null;
  const set = o.circle.split(',').map(Number);
  const times = [o.days.trim(), o.times.trim()].filter(Boolean);
  const afterTime = (p: number) => set.indexOf(p) > set.indexOf(8) && set.includes(8);
  const except = (p: number) => {
    const word = afterTime(p) || set.includes(12) ? 'except' : 'Except';
    const list = chosenClasses(p, o.classes);
    if (p === 15 && list.length === 1 && list[0].startsWith('for ')) return [`${word} for`, list[0].slice(4)];
    return listLines(word, list);
  };
  const ice = o.ice === 'snow' ? ['Snow', 'drifts'] : ['Ice'];
  const groups = set.map((p): string[] => {
    switch (p) {
      case 1: return ['One way'];
      case 2: return ['Dual', 'carriageway'];
      case 3: case 11: case 15: return except(p);
      case 4: return ['For', o.distance];
      case 5: return ['End'];
      case 6: return ice;
      case 7: return [o.ice === 'snow' ? 'Snowdrifts for' : 'Ice for', o.distance];
      case 8: return times;
      case 9: return ['Give way to', 'oncoming', 'vehicles'];
      case 10: return ['Give way to', 'oncoming', 'vehicles for', o.distance];
      case 12: return ['Play Street', 'except for', 'access'];
      case 13: return ['Play Street', ...times, 'except for', 'access'];
      case 14: return ['No vehicles'];
      case 16: return o.ice === 'snow' ? ['No inflammables', 'or explosives'] : ['No', 'explosives'];
      case 17: return ['and', 'authorised', 'vehicles'];
      default: return [];
    }
  });
  return { groups: groups.map((g) => g.filter((l) => l.trim())).filter((g) => g.length), arrow: '' };
}

/** The rule check: every result shown beside the drawing comes from here. */
import { isReplaced } from '../engine/fonts';
import { usFonts } from '../engine/own';
import { badDistance, blockText, bySize, officialFor, permittedPlates, plateText, signSize, wordsOf } from '../engine/official';
import { VARIANTS } from '../engine/variants';
import { UK_SCHEMES, type UkStatus } from '../engine/colors';
import { RULES, armStatuses, signStatuses } from '../engine/backgrounds';
import { isDark } from '../engine/uk-common';
import type { Built } from '../engine/layout';
import { roadOf, type Arm, type Doc, type UkDoc, type UsDoc } from '../engine/model';
import { LANE_DISTANCES } from '../engine/uk-lanes';
import type { Box, Issue } from '../engine/scene';
import { LETTERS } from '../engine/us';

import { X_HEIGHTS, languageSizes } from '../engine/sizes';
export { X_HEIGHTS };

/** Appendix E: [upper speed in mph, recommended x-height, minimum x-height]. */
export const X_TABLE = {
  advance: [[20, 75, 60], [30, 100, 75], [40, 125, 100], [50, 150, 125], [60, 200, 150], [70, 250, 200]],
  direction: [[20, 60, 50], [30, 75, 60], [40, 100, 75], [50, 125, 100], [60, 150, 125], [70, 200, 150]],
  confirm: [[30, 75, 60], [40, 100, 75], [50, 125, 100], [60, 150, 125], [70, 200, 150]],
  motorway: [[70, 300, 250]],
} as const;

export function xHeightFor(doc: UkDoc): { want: number; min: number } | null {
  const table = doc.type === 'flag' ? X_TABLE.direction : doc.type === 'confirm' ? X_TABLE.confirm
    : doc.type === 'motorway' || (doc.type === 'lanes' && doc.lanes.road === 'motorway') ? X_TABLE.motorway
    : doc.type === 'plate' || doc.type === 'custom' ? null : X_TABLE.advance;
  const status: UkStatus = roadOf(doc);
  const [low, high] = RULES[status].xh;
  // Cycle and pedestrian signs are read at walking pace; the law gives only the range.
  if (high <= 60) return { want: 40, min: low };
  if (!table) return null;
  const row = table.find(([mph]) => doc.speed <= mph) ?? table[table.length - 1];
  const fit = (v: number) => Math.min(high, Math.max(low, v));
  return { want: fit(row[1]), min: fit(row[2]) };
}

/** How far apart two colours are in lightness, 1 (the same) to 21 (black on white). */
export function contrast(a: string, b: string): number {
  const light = (hex: string) => {
    const [r, g, bl] = [1, 3, 5].map((i) => {
      const v = parseInt(hex.slice(i, i + 2), 16) / 255;
      return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [x, y] = [light(a), light(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
}

const fontName = (id: string) => (id === 'transport-medium' ? 'Transport Medium' : 'Transport Heavy');

/** Smallest clearance rules, in sw, from lettering tiles to the inside of the border. */
export function clearanceBreaches(tiles: Box[], w: number, h: number, border: number, bottomMin: number) {
  const eps = 0.02;
  return tiles.filter((t) => t.tag !== 'patch' && (
    t.x - border < 2.5 - eps || w - border - (t.x + t.w) < 2.5 - eps ||
    t.y - border < 2.5 - eps || h - border - (t.y + t.h) < bottomMin - eps));
}

export function overlaps(tiles: Box[], tolerance: number): number {
  let n = 0;
  for (let i = 0; i < tiles.length; i++) for (let j = i + 1; j < tiles.length; j++) {
    const a = tiles[i], b = tiles[j];
    if (Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > tolerance && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > tolerance) n++;
  }
  return n;
}

function auditUk(doc: UkDoc, built: Built, strict: boolean): Issue[] {
  const out: Issue[] = [];
  const add = (level: Issue['level'], title: string, detail: string, ref?: string) => out.push({ level, title, detail, ref });
  const o = strict ? {} : doc.override;
  const status: UkStatus = roadOf(doc);
  const scheme = UK_SCHEMES[status];
  const need = status !== 'pedestrian' ? scheme.font : isDark(doc.walking.bg) ? 'transport-medium' : 'transport-heavy';
  const route = scheme.label.replace(/ \(.*\)/, '');
  const rule = RULES[status];

  if (!signStatuses(doc.type).includes(status)) add('fail', 'Violation: this background cannot be used on this kind of sign', `${scheme.label} has no route symbols or is not provided for here.`, rule.ref);
  else if (doc.xh < rule.xh[0] || doc.xh > rule.xh[1]) add('fail', 'Violation: x-height outside the legal range', `This background takes ${rule.xh[0]} to ${rule.xh[1]} mm.`, rule.ref);
  else add('pass', 'Background allowed', `x-height ${rule.xh[0]} to ${rule.xh[1]} mm`, rule.ref);
  const arms: Arm[] = doc.type === 'stack' ? doc.rows : doc.type === 'junction' ? Object.values(doc.junction) : doc.type === 'roundabout' ? doc.exits : doc.type === 'flag' ? [doc.flag] : doc.type === 'lanes' ? (doc.lanes.layout === 'over' ? [doc.lanes.ahead] : [doc.lanes.exit, doc.lanes.ahead]) : [];
  if (arms.some((a) => !armStatuses(status).includes(a.status))) add('fail', 'Violation: a panel this sign cannot carry', `On a ${route.toLowerCase()} sign the directions may be: ${armStatuses(status).map((v) => UK_SCHEMES[v].label).join(', ')}.`, 'TSRGD 2016 Sch 12 Part 8');
  if (arms.some((a) => a.route.trim() && !RULES[a.status].routes)) add('fail', 'Violation: route numbers are not allowed here', 'Parking, tourist, military and pedestrian legends carry no road numbers.', 'TSRGD 2016 Sch 12 Part 3 item 4');
  const lettered = [...arms, ...(doc.type === 'confirm' ? doc.confirm.dests : []), ...(doc.type === 'motorway' ? [doc.motorway.arm] : []), ...(doc.type === 'plate' ? [doc.plate] : [])];
  if (lettered.some((a) => a.font) || Object.values(doc.fonts ?? {}).some(Boolean)) add('fail', 'Violation: an element has its own lettering', 'Every legend on the sign uses the alphabet its background calls for.', 'TSM Ch7 2.1.1');
  if (status === 'pedestrian' && contrast(doc.walking.bg, doc.walking.fg) < 3) add('fail', 'Violation: colours do not contrast', 'Pick a lighter or darker lettering colour.', rule.ref);

  if (o.font && o.font !== need) {
    add('fail', `Violation: ${route} text must use ${fontName(need)}, not ${fontName(o.font).split(' ')[1]}`, 'The alphabet is fixed by the background colour.', 'TSM Ch7 2.1.1');
  } else if (isReplaced(need)) {
    add('warn', `Your own file is standing in for ${fontName(need)}`, 'The lettering is only as correct as that file. Remove it under Alphabets to go back to the built-in one.', 'TSM Ch7 2.1.1');
  } else add('pass', 'Alphabet matches background', `${fontName(need)} on ${route.toLowerCase()}`, 'TSM Ch7 2.1.1');

  if (o.bg || o.fg || o.border) add('fail', 'Violation: colours differ from the prescribed ones', `${route} signs have fixed background, legend and border colours.`, 'TSRGD 2016 Sch 12');
  else add('pass', 'Prescribed colours', scheme.label);

  if (o.borderSw !== undefined && o.borderSw !== 1.5) add('fail', 'Violation: border must be 1.5 sw', `It is set to ${o.borderSw} sw.`, 'TSM Ch7 2.5.4');
  if (o.wordSw !== undefined && o.wordSw !== 2.5) add('fail', 'Violation: word space must be 2.5 sw', `It is set to ${o.wordSw} sw.`, 'TSM Ch7 2.3.2');

  if (!X_HEIGHTS.includes(doc.xh)) add('fail', 'Violation: not a standard x-height', `Use one of ${X_HEIGHTS.join(', ')} mm.`, 'TSM Ch7 2.5.9');
  const xt = rule.xh[1] <= 60 ? null : xHeightFor(doc);
  if (xt) {
    if (doc.xh < xt.min) add('fail', 'Violation: x-height too small for the speed', `${doc.speed} mph needs ${xt.want} mm (${xt.min} mm at the least).`, 'TSM Ch7 App E');
    else if (doc.xh < xt.want) add('warn', 'x-height at the reduced size', `${xt.want} mm is recommended at ${doc.speed} mph; ${xt.min} mm is for restricted sites.`, 'TSM Ch7 App E');
    else add('pass', 'x-height suits the speed', `${doc.speed} mph needs ${xt.want} mm`, 'TSM Ch7 App E');
  }

  const b = o.borderSw ?? 1.5;
  const allCaps = doc.type === 'plate' && doc.plate.lines === doc.plate.lines.toLocaleUpperCase('en-GB');
  if (clearanceBreaches(built.tiles, built.w, built.h, b, allCaps ? 1.2 : 1.5).length) add('fail', 'Violation: Minimum edge clearance breached', 'Lettering needs 2.5 sw at the sides and top and 1.5 sw below.', 'TSM Ch7 2.5');
  else add('pass', 'Edge clearance', 'All lettering clears the border.', 'TSM Ch7 2.5');

  if (overlaps(built.tiles, 0.2)) add('fail', 'Legend overlaps', 'Two tile groups occupy the same space. Shorten a name, break it with | or change the layout.');

  if (doc.type === 'lanes') {
    const L = doc.lanes;
    if (L.layout === 'plain' && L.distance.trim() && !LANE_DISTANCES.includes(L.distance.trim())) add('fail', 'Violation: not a permitted distance', `Use ${LANE_DISTANCES.join(', ')} miles. Any other needs authorisation.`, 'TSM Ch7 6.1.9');
    if (arms.some((a) => !a.names.trim() && !a.route.trim())) add('fail', 'Violation: a group of lanes leads nowhere', 'Give each a destination or a road number.', 'TSM Ch7 6.1');
    if (L.layout === 'over') {
      // 9.1.4: the face covers at least three quarters of the width of each lane it serves, and over a single lane may hang over an adjoining lane by a quarter at most.
      const lanesN = Math.min(4, Math.max(1, Math.round(L.ahead.lanes) || 1));
      if (!L.laneWidth) add('info', 'Road lane width not set', 'Give the width of one road lane to check the face covers the lanes under it (9.1.4).', 'TSM Ch7 9.1.4');
      else {
        const have = (built.w * doc.xh) / 4 / (lanesN * L.laneWidth);
        if (have < 0.75) add('fail', 'Violation: the sign covers too little of its lanes', 'It must cover at least three quarters of the width of each lane it applies to.', 'TSM Ch7 9.1.4');
        else if (have > 1 + 0.5 / lanesN) add('fail', 'Violation: the sign hangs too far over the next lane', 'It may extend over an adjoining lane by no more than a quarter of a lane.', 'TSM Ch7 9.1.4');
        else add('pass', 'Covers its lanes', 'At least three quarters of each lane it applies to, and no more than a quarter lane over the next.', 'TSM Ch7 9.1.4');
      }
      add('pass', 'Gantry lane arrows and bar', 'Downward arrows 17 sw wide and 7 deep, centred over the lanes, with a bar 2.5 sw from each side.', 'TSM Ch7 9.1.4, Figures 9-1 and 9-3');
    } else {
      add('pass', 'Lane arrows, lines and bars', '18 sw arrows with their tops level, lanes within two to one, and a bar only where two or more lanes lead to one place.', 'TSM Ch7 6.1.3 to 6.1.6');
      if (L.layout !== 'plain') add('pass', 'Chevron marking', 'The prescribed three chevrons; only its height on the sign changes.', 'TSRGD 2016 Sch 12 Part 5 item 6');
    }
  }

  if (doc.lang === 'cy') add('info', 'Welsh goes above English', 'Bilingual direction signs need Welsh Government authorisation.', 'TSM Ch7 16');
  if (doc.lang === 'gd') add('warn', 'Gaelic is prescribed in Scotland only', ['primary', 'nonprimary', 'local', 'tourist'].includes(status)
    ? 'Gaelic goes above English in the contrasting colour.' : 'It is only provided for on primary, non-primary and tourist signs.', 'TSRGD 2016 Sch 12 Part 3');
  if (doc.lang === 'other') {
    add('warn', 'Second language of your own', 'Laid out by the Welsh or Gaelic rules, but it is not a TSRGD-prescribed sign.');
    const sz = languageSizes(doc.xh, doc.second.size);
    const small = Math.round(doc.xh * Math.min(sz.english, sz.second));
    const least = xt ? xt.min : 0;
    if (least && small < least) add('fail', 'Violation: the smaller language is below the minimum x-height', `It is x ${small} mm; ${least} mm is the least at ${doc.speed} mph. Set both languages the same size.`, 'TSM Ch7 App E');
    else if (sz.english === sz.second) add('pass', 'Both languages the same size', `x ${doc.xh} mm each`, 'TSM Ch7 16');
    else add('pass', 'Languages one size step apart', `x ${doc.xh} mm and ${small} mm`, 'TSM Ch7 App E');
  }

  add('info', 'How far this is verified', 'Spacing follows the Chapter 7 figures. Tile widths come from the loaded alphabets, not from DfT working drawings.');
  return out;
}

function auditUs(doc: UsDoc, built: Built, strict: boolean): Issue[] {
  const out: Issue[] = [];
  const add = (level: Issue['level'], title: string, detail: string, ref?: string) => out.push({ level, title, detail, ref });
  const facts = built.facts!;
  const o = strict ? {} : doc.override;
  if (doc.type === 'guide') {
    const min = LETTERS[doc.roadClass].upper[doc.interchange];
    if (facts.capHeight < min - 0.01) add('fail', 'Violation: capital height below the minimum', `${min.toFixed(1)} in is the minimum for this road and interchange.`, `MUTCD Table ${doc.roadClass === 'freeway' ? '2E-4' : '2E-2'}`);
    else add('pass', 'Letter height', `${facts.capHeight.toFixed(1)} in capitals`, `MUTCD Table ${doc.roadClass === 'freeway' ? '2E-4' : '2E-2'}`);
    const names = doc.dests.split('\n').filter((v) => v.trim()).length;
    const legend = names + (doc.bottom === 'distance' || doc.bottom === 'exitonly' ? 1 : 0);
    if (names > 2) add('fail', 'Violation: more than two destination names', `${names} names are on this sign.`, 'MUTCD 2E');
    else add('pass', 'Destination count', `${names} of 2 allowed`, 'MUTCD 2E');
    if (legend > 3) add('fail', 'Violation: more than three lines of legend', `${legend} lines are on this sign.`, 'MUTCD 2E');
  } else if (facts.capHeight < facts.minCap - 0.01) {
    add('fail', 'Violation: capital height below the minimum', `${facts.minCap} in is the minimum.`);
  }
  if (o.bg || o.fg) add('fail', 'Violation: colours differ from the standard ones', 'Sign colours are fixed by the sign’s purpose.', 'MUTCD 2A');
  else add('pass', 'Standard colours', 'MUTCD colour for this sign');
  if (!strict && usFonts(doc).length) add('fail', 'Violation: an element has its own lettering', 'MUTCD signs use the FHWA alphabet series.');
  if (facts.overflow) add('fail', 'Legend does not fit', 'Even Series B is too wide. Use fewer words or a larger sign.');
  else if (facts.shrunk && facts.shrunk !== 'fhwa-e') add('info', 'Narrower series used', `Series ${facts.shrunk.slice(5).toUpperCase()} to fit the sign.`);
  add('warn', 'US layout not yet verified', 'Dimensions have not been checked against the Standard Highway Signs drawing.');
  add('info', 'Alphabet source', 'FHWA series outlines are the Roadgeek re-creations.');
  return out;
}

function auditOfficial(doc: UkDoc, strict: boolean): Issue[] {
  const out: Issue[] = [];
  const add = (level: Issue['level'], title: string, detail: string, ref?: string) => out.push({ level, title, detail, ref });
  const o = doc.official;
  const sign = officialFor(o);
  const { size } = signSize(sign, o);
  add('pass', 'Official artwork', `Diagram ${sign.code}, from the Department for Transport’s sign images. Crown copyright.`, 'TSRGD 2016');
  if (!bySize(sign)) add('info', 'Size not checked', 'This sign is drawn in proportion. Take its size from the working drawing or the x-height table.');
  else if (sign.sizes!.includes(size)) add('pass', 'Permitted size', `${size} mm ${sign.shape === 'circle' ? 'diameter' : 'high'}`, sign.code === '515' ? 'TSM Chapter 4 para 3.4.4' : undefined);
  else add('fail', 'Violation: not a permitted size', `Use ${sign.sizes!.join(', ')} mm.`);

  const text = plateText(sign, o, strict);
  if (!strict && o.font && text) add('fail', 'Violation: the plate has its own lettering', 'Plates under official signs are set in Transport Heavy.');
  if (!strict && o.own.trim()) add('fail', 'Violation: plate wording is not one the sign permits', 'Clear “Your own wording” to go back to the permitted legends.', 'TSRGD 2016');
  else if (text) add('pass', 'Permitted plate', 'This wording is one the sign’s table entry allows.', sign.shape === 'circle' ? 'TSRGD 2016 Sch 3' : 'TSRGD 2016 Sch 2');
  else if (permittedPlates(sign)) add('info', 'No plate', 'This sign may carry a plate; choose one on the left.');
  if (text) {
    const bad = badDistance(text);
    if (bad.length) add('warn', 'Check the distance', `“${bad[0]}” is not how a distance is written. Use for example 400 yds, ½ mile or 2 miles.`, 'TSRGD 2016 Sch 18');
    if (text.groups.flat().some((l) => /\b([01]?\d|2[0-3])[:.]?[0-5]\d\b(?!\s*[ap]m)|\b(1[3-9]|2[0-4])\s*[ap]m\b/i.test(l) && !/ m\)/.test(l))) add('warn', 'Check the times', 'Times are written in the 12-hour form, such as 8 am - 6 pm.', 'TSRGD 2016 Sch 18');
    if (text.groups.flat().some((l) => !l.trim())) add('warn', 'Plate has an empty line', 'Fill in every field on the left.');
  }
  // Wording typed over the sign's own words: allowed only where the schedule's table says so.
  const typed = strict ? [] : Object.entries(o.words ?? {}).filter(([i]) => wordsOf(sign.id)[+i]?.ph === undefined);
  if (typed.length) {
    const rule = VARIANTS[sign.code];
    const blocks = wordsOf(sign.id);
    const shown = typed.map(([i, t]) => `“${(blocks[+i] ? blockText(blocks[+i]!) : '').replace(/\n/g, ' / ')}” is now “${t.replace(/\n/g, ' / ')}”`).join('; ');
    if (!rule) add('warn', 'Wording changed: check the schedule', `${shown}. Look at this sign's row in the TSRGD schedule for the variants it permits.`, 'TSRGD 2016');
    else if (!rule.words) add('fail', 'Violation: this sign\'s wording may not be varied', `${shown}. ${rule.allowed.length ? `The table only lets you: ${rule.allowed.join('; ')}.` : 'Its table entry allows no variants.'}`, rule.ref);
    else add('pass', 'Wording varied as the table permits', `${shown}. The table lets you: ${rule.allowed.join('; ')}.`, rule.ref);
  }
  return out;
}

export function audit(chosen: Doc, built: Built, strict: boolean): Issue[] {
  // An x-height of 0 means "recommended": check the figure the drawing was made with.
  const doc = chosen.uk.xh ? chosen : { ...chosen, uk: { ...chosen.uk, xh: xHeightFor(chosen.uk)?.want ?? 100 } };
  const type = doc.country === 'uk' ? doc.uk.type : doc.us.type;
  // A sign opened from the library as a drawing has no layout of its own to measure.
  if (doc.picture) return [{ level: 'warn', title: 'Community drawing', detail: `This drawing has not been checked against ${doc.country === 'uk' ? 'TSRGD' : 'the MUTCD'}.` }, ...built.issues];
  if (type === 'free') {
    const own: Issue[] = [{ level: 'warn', title: 'Your own design', detail: 'No rules are applied here, so this is not a sign either standard permits.' }];
    if (built.missing.length) own.unshift({ level: 'fail', title: 'Characters missing from the lettering', detail: `Not drawn: ${built.missing.join(' ')}` });
    return [...own, ...built.issues];
  }
  const custom = type === 'custom';
  const out = custom
    ? [{ level: 'warn', title: 'Not a prescribed sign', detail: 'Neither TSRGD nor the MUTCD defines signs in this script. UK spacing is applied.' } as Issue]
    : doc.country === 'uk' ? (doc.uk.type === 'official' ? auditOfficial(doc.uk, strict) : auditUk(doc.uk, built, strict)) : auditUs(doc.us, built, strict);
  if (built.missing.length) out.unshift({ level: 'fail', title: 'Characters missing from the alphabet', detail: `Not drawn: ${built.missing.join(' ')}` });
  const rank = { fail: 0, warn: 1, pass: 2, info: 3 };
  return [...out, ...built.issues].sort((a, z) => rank[a.level] - rank[z.level]);
}

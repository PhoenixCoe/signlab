/**
 * What the schedules let a sign's wording vary. Read from the "Permitted variants" column of each sign table.
 * A sign with no entry here has not been read yet, so a change to its wording is flagged to be checked rather than refused.
 */
export interface Variant {
  /** Where the sign is in the Regulations. */
  ref: string;
  /** Whether the words on the sign may be changed at all. */
  words: boolean;
  /** What the table lets be changed or added, in plain words. */
  allowed: string[];
}

const S7 = 'TSRGD 2016 Sch 7 Part 2';
const fixed = (ref = S7): Variant => ({ ref, words: false, allowed: [] });
const period = (...allowed: string[]): Variant => ({ ref: S7, words: true, allowed });
const vary = (ref: string, words: boolean, ...allowed: string[]): Variant => ({ ref, words, allowed });
const S8 = 'TSRGD 2016 Sch 8 sign table';
const S9 = 'TSRGD 2016 Sch 9 sign table';
const S10 = 'TSRGD 2016 Sch 10 Part 2';

export const VARIANTS: Record<string, Variant> = {
  '664': fixed(), '664.1': fixed(), '664.2': fixed(), '640.5': fixed(), '647': fixed(), '642.4': fixed(), '642.5': fixed(),
  '663.4': fixed(), '664.3': fixed(), '667.2': fixed(), '668.2': fixed(),
  '666': period('the number on the lorry symbol may be varied', 'the lorry symbol or the bus symbol may be left out'),
  '646': period('the days of the week may be varied', 'the times in the am and pm panels may be varied to any other periods'),
  '667': { ref: S7, words: false, allowed: ['an arrow pointing left or right may be added'] },
  '668': { ref: S7, words: false, allowed: ['an arrow pointing left or right may be added'] },
  '667.1': period('an arrow pointing left or right may be added in the lower panel', '“In marked bays” may be added or put in place of the times', 'the time period may be varied'),
  '668.1': period('an arrow pointing left or right may be added in the lower panel', '“In marked bays” may be added or put in place of the times', 'the time period may be varied'),
  // Schedule 8: signs for pedestrian zones and charging schemes (the Permitted variants column).
  '618.3B': vary(S8, true, 'the time period in the upper panel may be left out or varied', 'the middle panel may show exceptions: “buses” or “local buses”, “taxis”, “for access”, “for loading” or “for loading by” with the vehicle, joined by “and” or “&” before the last'),
  '618.3C': vary(S8, true, 'the time period in the upper panel may be left out or varied', 'the middle panel may show exceptions: “buses” or “local buses”, “taxis”, “for access”, “for loading” or “for loading by” with the vehicle, joined by “and” or “&” before the last'),
  '618.4A': fixed(S8), '618.4B': fixed(S8), '679': fixed(S8),
  '677': vary(S8, true, 'the traffic authority name and logo in the upper panel may be varied, or the panel left out', 'the zone name in the middle panel may be varied', 'the time period in the lower panel may be varied', 'the charge and “Pay on entry”, “Pay on exit”, “per day” or “per vehicle” may be included above the time period'),
  '678': vary(S8, true, 'the zone name in the upper panel may be varied, or be “Congestion”', 'the charge may be varied or left out', '“Pay on exit” may be varied to “Pay on entry” or, if the charge is shown, “per day” or “per vehicle”', 'the time period may be varied'),
  '818.6': vary(S8, true, 'the time period in the upper panel may be varied', 'the distance in the lower panel may be varied', '“ahead” may be centred below the distance, or replaced by a horizontal arrow to the left or right'),
  '818.7': vary(S8, true, 'the charge, “day” (which may become “vehicle”) and the time period in the upper panel may be varied', 'the distance in the lower panel may be varied', '“ahead” may be centred below the distance, or replaced by a horizontal arrow to the left or right'),
  '894': vary(S8, true, 'the “C” symbol may be put to the left of the camera symbol', 'a legend naming the enforcement authority, with any logo, may be added'),
  // Schedule 9: regulatory signs at junctions and miscellaneous regulatory signs (the tables read so far).
  '651': vary(S9, true, '“animals”, or the right hand symbol and “pedestrians”, or both, may be left out', 'the arrow may point horizontally to the right or be left out'),
  '626.2A': vary(S9, true, '“18t” may be “3t”, “7.5t”, “10t”, “13t”, “26t” or “33t”', '“WEAK BRIDGE” may be “WEAK ROAD”', 'the bottom panel may be left out'),
  '622.10': vary(S9, true, 'the tunnel restriction code letter “B” may be “C”, “D” or “E”'),
  '784.1': vary(S9, true, '“must phone” may be “must use SOS phone”'),
  '652': fixed(S9), '960.2': fixed(S9), '964': fixed(S9), '2931': fixed(S9), '2932': fixed(S9),
  '960.1': vary(S9, false, 'the number of upward arrows may be varied to show the lanes open to all traffic'),
  '960': vary(S9, false, 'the number of upward arrows may be varied', 'the cycle symbol may be left out and the downward arrow centred below the bus symbol', 'the bus symbol may be the local bus symbol'),
  '959.1': vary(S9, true, 'the vertical line and symbol in the upper panel may be moved to match the road marking, and a second line added', 'the time period may be varied', 'the bottom panel may be left out'),
  '959B': vary(S9, true, '“authorised vehicles” or “taxi”, or both, may be left out', 'the solo motorcycle symbol may be left out', 'the local bus symbol may be the bus symbol', 'the vertical line and symbols may be moved to match the road marking, and a second line added'),
  '2602.3': vary(S9, true, 'the route number may be varied and may include capital letters', 'the number may be in brackets, with more numbers in brackets', 'the background may be blue on a regional cycle route'),
  '2901': vary(S9, true, 'the motorway number may be varied and put centrally above the motorway symbol', 'it may be in brackets, or written “A 123 (M)” with “(M)” centred below'),
  '2930': vary(S9, true, '“1 mile” may be “½ mile”'),
  // Schedule 10: speed limit signs.
  '670': vary(S10, true, 'the numerals may be varied', 'on a variable message sign made of light-emitting characters the diameter may be 1300 mm'),
  '671': fixed(S10), '675B': fixed(S10), '676': fixed(S10),
  '672': vary(S10, true, 'the numerals may be varied'), '673': vary(S10, true, 'the numerals may be varied'),
  '674': vary(S10, true, 'the place name may be varied, left out, or replaced by a road safety slogan', 'the symbol or pictogram in the lower panel may be varied or left out', 'the place name may be in any lettering and any contrasting colours except red; no advertising or political slogans', 'the lower panel may be left out'),
  '675A': vary(S10, true, 'the numerals in the upper panel may be varied'),
};

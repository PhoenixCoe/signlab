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
const fixed = (): Variant => ({ ref: S7, words: false, allowed: [] });
const period = (...allowed: string[]): Variant => ({ ref: S7, words: true, allowed });

export const VARIANTS: Record<string, Variant> = {
  '664': fixed(), '664.1': fixed(), '664.2': fixed(), '640.5': fixed(), '647': fixed(), '642.4': fixed(), '642.5': fixed(),
  '663.4': fixed(), '664.3': fixed(), '667.2': fixed(), '668.2': fixed(),
  '666': period('the number on the lorry symbol may be varied', 'the lorry symbol or the bus symbol may be left out'),
  '646': period('the days of the week may be varied', 'the times in the am and pm panels may be varied to any other periods'),
  '667': { ref: S7, words: false, allowed: ['an arrow pointing left or right may be added'] },
  '668': { ref: S7, words: false, allowed: ['an arrow pointing left or right may be added'] },
  '667.1': period('an arrow pointing left or right may be added in the lower panel', '“In marked bays” may be added or put in place of the times', 'the time period may be varied'),
  '668.1': period('an arrow pointing left or right may be added in the lower panel', '“In marked bays” may be added or put in place of the times', 'the time period may be varied'),
};

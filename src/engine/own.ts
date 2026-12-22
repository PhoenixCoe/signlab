/**
 * Lettering chosen for a single element. It is only ever used in free edit: the strict lock takes it
 * off again, because both standards fix the alphabet.
 */
import { SHIPPED_IDS } from './builtin';
import { atlasFor, run, type FontId, type Run } from './fonts';
import type { Doc, UsDoc } from './model';
import { shaped, fontStem, type Shaped } from './shaped';
import { atlasStem } from './stem';

export const isAlphabet = (key: string): key is FontId => (SHIPPED_IDS as string[]).includes(key);

/**
 * Shapes text in a loaded font. Null when the font is not ready, or when it has none of the characters of a
 * text the sign alphabets can draw: an Arabic font given to a direction leaves its road number as it was.
 * A line the font draws only in part stays in the chosen font, with the missing characters reported, so a
 * letter the font lacks never turns the whole line into English.
 */
export function ownShaped(key: string, text: string, cap: number, fill: string, grow = 0): Shaped | null {
  const s = shaped(key, text, cap, fill, grow);
  if (!s || !s.missing.length) return s;
  const wanted = [...text].filter((c) => c.trim()).length;
  const lacking = s.missing.filter((c) => c.trim()).length;
  return lacking >= wanted && !run('transport-medium', text, 1, fill).missing.length ? null : s;
}

/**
 * How thick a second language's strokes are drawn, as a share of the sign's own alphabet at the same capital height.
 * One setting for every sign: a little lighter than the Transport strokes beside it, so the script does not look heavy.
 */
export const OWN_WEIGHT = 0.9;

/**
 * How much thicker (in design units) a loaded font's strokes must be to reach OWN_WEIGHT of the sign's own alphabet at
 * the same capital height; 0 when the font is as thick already, or its thickness cannot be measured.
 */
export function matchGrow(key: string, alphabet: FontId, cap: number): number {
  const mine = fontStem(key);
  const theirs = atlasStem(alphabet) * OWN_WEIGHT;
  return mine && theirs > mine ? (theirs - mine) * cap : 0;
}

/**
 * A drawn alphabet or a loaded font, matched on capital height. Null when nothing was chosen, or the
 * font is still loading, so that the standard alphabet is drawn instead.
 */
export function ownRun(key: string | undefined, text: string, cap: number, fill: string, space?: number): Run | null {
  if (!key) return null;
  if (!isAlphabet(key)) return ownShaped(key, text, cap, fill);
  const a = atlasFor(key);
  return run(key, text, cap / a.cap, fill, space === undefined ? {} : { space: (space / cap) * a.cap });
}

const some = (fonts?: Record<string, string>) => Object.values(fonts ?? {}).filter(Boolean);
export const usFonts = (us: UsDoc) => [...some(us.fonts), ...us.shields.map((s) => s.font), ...us.lines.map((l) => l.font)].filter((f): f is string => !!f);

/** A US sign as the standard draws it: no free-edit colours, sizes or lettering. */
export const plainUs = (us: UsDoc): UsDoc => ({
  ...us, override: {}, fonts: {},
  shields: us.shields.map((s) => ({ ...s, font: undefined })),
  lines: us.lines.map((l) => ({ ...l, font: undefined })),
});

/** Every font any part of the document asks for, so that bundled ones can be fetched. */
export function fontsWanted(doc: Doc): string[] {
  const { uk } = doc;
  const elements = [
    ...some(uk.fonts), ...[...uk.rows, ...uk.exits, ...Object.values(uk.junction), uk.flag, uk.motorway.arm, uk.lanes.exit, uk.lanes.ahead, ...uk.confirm.dests, uk.plate].map((a) => a.font),
    uk.official.font, uk.second.font, ...usFonts(doc.us),
    ...((doc.country === 'uk' ? uk.type : doc.us.type) === 'custom' ? doc.custom.lines.map((l) => l.font) : []),
    ...((doc.country === 'uk' ? uk.type : doc.us.type) === 'free' ? doc.free.items.map((i) => i.font) : []), ...(doc.edits?.added ?? []).map((i) => i.font),
  ];
  return [...new Set(elements.filter((f): f is string => !!f))];
}

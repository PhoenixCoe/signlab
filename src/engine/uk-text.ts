/**
 * How a legend is broken into groups of tiles, with the gap before each group in stroke widths.
 * Traffic Signs Manual Chapter 7, Figures 2-2 and 2-3.
 */
export interface Seg { t: string; gap: number }

const ROUTE = /^(\()?([ABM])(\d{1,4})(\(M\))?(\))?([,.])?$/;
const NUMERIC = /^£?\d[\d.,½¼¾⅓⅔]*$|^[½¼¾⅓⅔]$/;

export const isRoute = (word: string) => ROUTE.test(word);

/** Join "A 483" and "A1 (M)" so that they are spaced as one route number. */
export const normaliseRoutes = (text: string) =>
  text.replace(/(^|[\s(])([ABM])\s+(?=\d)/g, '$1$2').replace(/(\d)\s+\(M\)/g, '$1(M)');

export function segments(text: string, wordGap = 2.5): Seg[] {
  const words = normaliseRoutes(text.trim()).split(/\s+/).filter(Boolean)
    // "1m" and "£25m" typed without a space still take their own spacing.
    .flatMap((w) => (/^£\d+m$/.test(w) ? [w.slice(0, -1), '\u0001m'] : /^[\d½¼¾⅓⅔]+m$/.test(w) ? [w.slice(0, -1), 'm'] : [w]));
  const out: Seg[] = [];
  words.forEach((raw, i) => {
    const prev = words[i - 1] ?? '';
    const next = words[i + 1] ?? '';
    let word = raw;
    let gap = i ? wordGap : 0;
    if (i) {
      if (word === '\u0001m') { gap = 0.5; word = 'm'; }
      else if (prev.endsWith(',')) gap = 1.5;
      else if (/^\p{Lu}\p{Ll}{0,2}\.$/u.test(prev)) gap = 1.5;
      else if (word === 'm' && NUMERIC.test(prev)) gap = 1;
      else if (prev === 'J' && /^\d/.test(word)) gap = 1;
      else if (/^(yds|am|pm|mins)$/.test(word) && NUMERIC.test(prev)) gap = 1.5;
      else if (word === '&' && /^\p{Lu}$/u.test(prev) && /^\p{Lu}$/u.test(next)) gap = 1.5;
      else if (prev === '&' && /^\p{Lu}$/u.test(word) && /^\p{Lu}$/u.test(words[i - 2] ?? '')) gap = 1.5;
    }
    const route = ROUTE.exec(word);
    if (route) {
      const [, open = '', letter, digits, motorway = '', close = '', punct = ''] = route;
      out.push({ t: open + letter, gap });
      out.push({ t: digits + (motorway ? '' : close + punct), gap: 1 });
      if (motorway) out.push({ t: motorway + close + punct, gap: 1 });
      return;
    }
    // 1.5 sw each side of a hyphen.
    const parts = word.split(/(-)/).filter(Boolean);
    parts.forEach((t, j) => out.push({ t, gap: j ? 1.5 : gap }));
  });
  return out;
}

export const hasDescender = (s: string) => /[gjpqyQ,;()½¼¾⅓⅔]/.test(s);
export const hasAccentedCapital = (s: string) => /^[ÀÈÌÒÙÁÉÍÓÚÂÊÎÔÛŴŶÄËÏÖÜ]|[\s-][ÀÈÌÒÙÁÉÍÓÚÂÊÎÔÛŴŶÄËÏÖÜ]/.test(s.normalize('NFC'));

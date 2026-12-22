/** Standard x-heights in mm (TSM Chapter 7, 2.5.9) and the sizes two languages take on one sign. */
export const X_HEIGHTS = [25, 30, 40, 50, 60, 75, 100, 125, 150, 200, 250, 300, 400];

/** The next size down in the series, or the same size when there is none. */
export const stepBelow = (xh: number): number => [...X_HEIGHTS].reverse().find((v) => v < xh - 1e-6) ?? xh;

/**
 * Both languages the same size (the default), or one a single step larger than the other, either one.
 * `second` and `english` name the language that is the larger.
 */
export type LanguageSizes = 'equal' | 'second' | 'english';

/** What each language's size is, as a share of the sign's x-height, which belongs to the larger language. */
export function languageSizes(xh: number, rule: LanguageSizes | undefined): { english: number; second: number } {
  const step = xh > 0 ? stepBelow(xh) / xh : 1;
  if (rule === 'second') return { english: step, second: 1 };
  if (rule === 'english') return { english: 1, second: step };
  return { english: 1, second: 1 };
}

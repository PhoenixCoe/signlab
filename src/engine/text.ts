/** Tidy what people type into the characters a sign actually carries. */
const FRACTIONS: Record<string, string> = { '1/2': '½', '1/4': '¼', '3/4': '¾', '1/3': '⅓', '2/3': '⅔' };
const FRAC = '(1\\/2|1\\/4|3\\/4|1\\/3|2\\/3)(?![\\d/])';

export function typeset(text: string): string {
  return text
    // "1 1/2" closes up to "1½", but not after a route number such as "M1 1/2".
    .replace(new RegExp(`(^|[\\s(|])(\\d+)[ \\u00a0]+${FRAC}`, 'g'), (_, before: string, n: string, f: string) => before + n + FRACTIONS[f])
    .replace(new RegExp(`(^|[^\\d/])${FRAC}`, 'g'), (_, before: string, f: string) => before + FRACTIONS[f])
    // Feet and inches: 7'6", 7' 6" and 7'-6" all become the official marks.
    .replace(/(\d)\s*['’′]\s*-?\s*(\d{1,2})\s*(?:"|”|″|'')/g, '$1′$2″')
    .replace(/\.\.\./g, '…');
}

/** The same tidying for every string in a sign's description. Font names and keys are left alone. */
export function typesetDeep<T>(value: T, key = ''): T {
  if (typeof value === 'string') return (/font|colour|bg|fg|border|code|key|circle|extra|id$|^(src|svg|d|tf|href)$/i.test(key) ? value : typeset(value)) as T;
  if (Array.isArray(value)) return value.map((v) => typesetDeep(v, key)) as T;
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, typesetDeep(v, k)])) as T;
  return value;
}

import { useEffect, useState } from 'react';
import index from '../data/signs/index.json';

export type Entry = [id: string, country: string, category: string, code: string, name: string, w: number, h: number];
export const SIGNS = index as unknown as Entry[];
const FILES = import.meta.glob<string[]>('../data/signs/{uk,us}-*.json', { import: 'default' });

/** Each category file is fetched the first time one of its signs is shown. */
export function useArtwork(entries: Pick<Entry, 0 | 1 | 2>[] | [string, string, string][]) {
  const [art, setArt] = useState<Record<string, string[]>>({});
  const [error, setError] = useState('');
  const keys = [...new Set(entries.map((e) => `${e[1]}-${e[2]}`))].sort().join(' ');
  useEffect(() => {
    keys.split(' ').filter((k) => k && !art[k]).forEach((k) => {
      FILES[`../data/signs/${k}.json`]?.().then((list) => setArt((a) => ({ ...a, [k]: list })), () => setError('Some artwork could not be loaded. Reload the page to try again.'));
    });
  }, [keys]); // eslint-disable-line react-hooks/exhaustive-deps
  return { svgOf: (e: [string, string, string] | Entry) => art[`${e[1]}-${e[2]}`]?.[Number(e[0].slice(e[0].lastIndexOf('-') + 1))], error };
}

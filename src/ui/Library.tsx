import { useEffect, useMemo, useState } from 'react';
import index from '../data/signs/index.json';
import { download } from '../export/files';
import { svgUrl } from './Board';

type Entry = [id: string, country: string, category: string, code: string, name: string, w: number, h: number];
const SIGNS = index as unknown as Entry[];
const FILES = import.meta.glob<string[]>('../data/signs/{uk,us}-*.json', { import: 'default' });
const PAGE = 60;

const title = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Each category file is fetched the first time one of its signs is shown. */
function useArtwork(entries: Entry[]) {
  const [art, setArt] = useState<Record<string, string[]>>({});
  const [error, setError] = useState('');
  const keys = [...new Set(entries.map((e) => `${e[1]}-${e[2]}`))].sort().join(' ');
  useEffect(() => {
    keys.split(' ').filter((k) => k && !art[k]).forEach((k) => {
      FILES[`../data/signs/${k}.json`]?.().then((list) => setArt((a) => ({ ...a, [k]: list })), () => setError('Some artwork could not be loaded. Reload the page to try again.'));
    });
  }, [keys]); // eslint-disable-line react-hooks/exhaustive-deps
  return { svgOf: (e: Entry) => art[`${e[1]}-${e[2]}`]?.[Number(e[0].slice(e[0].lastIndexOf('-') + 1))], error };
}

export function Library({ country }: { country: 'uk' | 'us' }) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const [limit, setLimit] = useState(PAGE);
  const mine = useMemo(() => SIGNS.filter((e) => e[1] === country), [country]);
  const categories = useMemo(() => [...new Set(mine.map((e) => e[2]))].sort(), [mine]);
  const found = useMemo(() => {
    const q = query.trim().toLowerCase();
    return mine.filter((e) => (!category || e[2] === category) && (!q || `${e[3]} ${e[4]}`.toLowerCase().includes(q)));
  }, [mine, query, category]);
  const shown = found.slice(0, limit);
  const { svgOf, error } = useArtwork(shown);

  useEffect(() => { setCategory(''); setLimit(PAGE); }, [country]);

  return (
    <main className="page">
      <h2>{country === 'uk' ? 'UK' : 'US'} sign library</h2>
      <p>Reference artwork from the open @road-signs library. It has not been checked against the official drawings, so check a sign before you make it.</p>
      <div className="filters">
        <input className="field" type="search" aria-label="Search signs" placeholder="Search by name or number" value={query} onChange={(e) => { setQuery(e.target.value); setLimit(PAGE); }} />
        <select className="field" aria-label="Category" value={category} onChange={(e) => { setCategory(e.target.value); setLimit(PAGE); }}>
          <option value="">All categories</option>
          {categories.map((c) => <option key={c} value={c}>{title(c)}</option>)}
        </select>
        <span role="status">{found.length} signs</span>
      </div>
      {error && <p className="alert" role="alert">{error}</p>}
      <ul className="cards">
        {shown.map((e) => {
          const svg = svgOf(e);
          return (
            <li key={e[0]} className="card">
              <div className="art">{svg ? <img src={svgUrl(svg)} alt={e[4]} loading="lazy" /> : <span>Loading</span>}</div>
              <div>
                <strong>{e[3]}</strong> {e[4]}<br />
                <button type="button" className="link" disabled={!svg} onClick={() => download(new Blob([svg!], { type: 'image/svg+xml' }), `${e[1]}-${e[3]}.svg`.replace(/[^\w.-]+/g, '-'))}>Download SVG</button>
              </div>
            </li>
          );
        })}
      </ul>
      {found.length > limit && <button type="button" className="btn add" onClick={() => setLimit(limit + PAGE)}>Show more</button>}
    </main>
  );
}

import { useEffect, useMemo, useState } from 'react';
import { download } from '../export/files';
import { SIGNS, useArtwork } from './art';
import { svgUrl } from './Board';

const PAGE = 60;

const official = (cat: string) => cat.startsWith('dft-');
const title = (cat: string) => { const s = cat.replace(/^dft-/, '').replace(/-/g, ' '); return s.charAt(0).toUpperCase() + s.slice(1) + (cat.startsWith('dft-') ? '' : ' (unofficial drawings)'); };

export function Library({ country, onOpen }: { country: 'uk' | 'us'; onOpen: (id: string) => void }) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const [limit, setLimit] = useState(PAGE);
  const mine = useMemo(() => SIGNS.filter((e) => e[1] === country), [country]);
  // The official groups come first.
  const categories = useMemo(() => [...new Set(mine.map((e) => e[2]))].sort((a, b) => Number(official(b)) - Number(official(a)) || a.localeCompare(b)), [mine]);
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
      <p>{country === 'uk' ? 'The Department for Transport’s own sign images (Crown copyright, Open Government Licence). Open one to choose its size and plates. The few marked unofficial come from a community library.'
        : 'Reference artwork from the open @road-signs library. It has not been checked against the official drawings, so check a sign before you make it.'}</p>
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
                {official(e[2]) && <><button type="button" className="link" onClick={() => onOpen(e[0])}>Open and edit</button>{' · '}</>}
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

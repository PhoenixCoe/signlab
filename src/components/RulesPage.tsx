'use client';
import { useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { RULEBOOK } from '@/data/rulebook';
import { readPrefs, writePrefs } from '@/lib/designs';
import type { Country } from '@/lib/catalog';
import { Nav } from './Nav';
import { Select } from './Select';

const id = (title: string) => title.toLowerCase().replace(/[^a-z0-9]+/g, '-');

export default function RulesPage() {
  const params = useSearchParams();
  const [country, setCountry] = useState<Country>(() => (params.get('k') === 'us' ? 'us' : params.get('k') === 'uk' ? 'uk' : readPrefs().country));
  const [want, setWant] = useState(() => params.get('s') ?? '');
  const book = RULEBOOK[country];
  const at = book.find((s) => id(s.title) === want) ?? book[0];

  useEffect(() => {
    const p = new URLSearchParams();
    if (country === 'us') p.set('k', 'us');
    if (at !== book[0]) p.set('s', id(at.title));
    window.history.replaceState(window.history.state, '', `${window.location.pathname}${p.size ? `?${p}` : ''}`);
  }, [country, at, book]);

  const pickCountry = (c: Country) => { setCountry(c); writePrefs({ country: c }); setWant(''); };

  return (
    <div className="pg full">
      <Nav active="rules" />
      <main className="lib">
        <aside className="libside">
          <div className="seg tight" role="group" aria-label="Country">
            <button type="button" aria-pressed={country === 'uk'} onClick={() => pickCountry('uk')}>UK</button>
            <button type="button" aria-pressed={country === 'us'} onClick={() => pickCountry('us')}>US</button>
          </div>
          <nav aria-label="Rule topics">
            {book.map((s) => (
              <button key={s.title} type="button" className={s === at ? 'on' : ''} aria-current={s === at ? 'true' : undefined} onClick={() => setWant(id(s.title))}>
                <span>{s.title}</span>{s.status !== 'checked' && <small>Unchecked</small>}
              </button>
            ))}
          </nav>
          <div className="pick">
            <Select label="Rule topic" value={id(at.title)} options={book.map((s) => [id(s.title), s.title] as const)} onChange={setWant} />
          </div>
        </aside>
        <article className="libmain rules">
          <h1>{at.title}</h1>
          <p className="source">
            <span className={`chip ${at.status === 'checked' ? 'ok' : 'bad'}`}>{at.status === 'checked' ? 'Checked' : 'Not yet checked'}</span>
            <span>{at.source}</span>
          </p>
          {at.blocks.map((b, i) => (
            <section key={`${at.title}-${i}`}>
              {b.heading && <h3>{b.heading}</h3>}
              {b.list && <ul className="list">{b.list.map((t) => <li key={t}>{t}</li>)}</ul>}
              {b.head && (
                <div className="scroll">
                  <table>
                    <thead><tr>{b.head.map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
                    <tbody>
                      {b.rows!.map((r, j) => (
                        <tr key={j}>{r.map((c, k) => <td key={k}>{/^#[0-9A-F]{6}$/i.test(c) && <i className="dot" style={{ background: c }} />}{c}</td>)}</tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          ))}
        </article>
      </main>
    </div>
  );
}

'use client';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import type { Doc } from '@/engine/model';
import { findSigns } from '@/engine/official';
import type { Entry } from '@/engine/picture';
import { libraryDoc, libraryName, SECTIONS, signsIn, TEMPLATES, templateDoc, type Country } from '@/lib/catalog';
import { createDesign, readPrefs, writePrefs } from '@/lib/designs';
import { Flag } from './Flag';
import { Icon } from './Icon';
import { Nav } from './Nav';
import { Select } from './Select';
import { Thumb } from './Thumb';

const PAGE = 60;

export default function Library() {
  const router = useRouter();
  const params = useSearchParams();
  const [country, setCountry] = useState<Country>(() => (params.get('k') === 'us' ? 'us' : params.get('k') === 'uk' ? 'uk' : readPrefs().country));
  const [section, setSection] = useState(() => params.get('c') ?? 'all');
  const [query, setQuery] = useState(() => params.get('q') ?? '');
  const [limit, setLimit] = useState(PAGE);

  const sections = SECTIONS[country];
  const at = sections.find((s) => s.id === section);
  const mine = useMemo(() => signsIn(country), [country]);
  const counts = useMemo(() => new Map(sections.map((s) => [s.id, mine.filter((e) => s.cats.includes(e[2])).length])), [sections, mine]);

  // The address keeps up with what is shown, so that it can be saved or sent on.
  useEffect(() => {
    const p = new URLSearchParams();
    if (country === 'us') p.set('k', 'us');
    if (section !== 'all') p.set('c', section);
    if (query.trim()) p.set('q', query.trim());
    const next = `${window.location.pathname}${p.size ? `?${p}` : ''}`;
    window.history.replaceState(window.history.state, '', next);
  }, [country, section, query]);
  useEffect(() => setLimit(PAGE), [country, section, query]);

  const found = useMemo(() => {
    const inside = at ? mine.filter((e) => at.cats.includes(e[2])) : mine;
    if (!query.trim()) return inside;
    return findSigns(inside.map((e) => ({ code: e[3], name: e[4], e })), query).map((v) => v.e);
  }, [mine, at, query]);
  const words = query.trim().toLowerCase();
  const templates = useMemo(() => {
    const list = at ? at.templates : sections.flatMap((s) => s.templates);
    return list.filter((t) => !words || `${TEMPLATES[t].name} ${TEMPLATES[t].line}`.toLowerCase().includes(words)).map((t) => ({ type: t, doc: templateDoc(country, t) }));
  }, [at, sections, words, country]);

  const open = (name: string, doc: Doc) => router.push(`/design/?id=${createDesign(name, doc).id}`);
  const openSign = (e: Entry) => open(libraryName(e), libraryDoc(e));
  const pickCountry = (c: Country) => { setCountry(c); writePrefs({ country: c }); setSection('all'); };

  const names: [string, string, number][] = [['all', 'All signs', mine.length], ...sections.map((s): [string, string, number] => [s.id, s.name, counts.get(s.id) ?? 0])];

  return (
    <div className="pg full">
      <Nav active="library" />
      <main className="lib">
        <aside className="libside">
          <div className="seg tight" role="group" aria-label="Country">
            {(['uk', 'us'] as const).map((c) => (
              <button key={c} type="button" className="withflag" aria-pressed={country === c} onClick={() => pickCountry(c)}><Flag country={c} height={15} />{c.toUpperCase()}</button>
            ))}
          </div>
          <nav aria-label="Sign groups">
            {names.map(([id, name, n]) => (
              <button key={id} type="button" className={id === (at ? at.id : 'all') ? 'on' : ''} aria-current={id === (at ? at.id : 'all') ? 'true' : undefined} onClick={() => setSection(id)}>
                <span>{name}</span>{n > 0 && <small>{n}</small>}
              </button>
            ))}
          </nav>
          <div className="pick">
            <Select label="Sign group" value={at ? at.id : 'all'} options={names.map(([id, name, n]) => [id, n > 0 ? `${name} (${n})` : name] as const)} onChange={setSection} />
          </div>
        </aside>
        <div className="libmain">
          <div className="head">
            <h1>{at ? at.name : 'All signs'}</h1>
            <label className="search">
              <Icon name="search" size={17} />
              <input type="search" aria-label="Search by name or number" placeholder="Search by name or number" value={query} onChange={(e) => setQuery(e.target.value)} />
            </label>
          </div>

          {templates.length > 0 && (
            <section>
              <h3>Fill in your own</h3>
              <ul className="grid temps">
                {templates.map((t) => (
                  <li key={t.type} className="card">
                    <button type="button" className="plate" onClick={() => open(t.type === 'free' ? 'Blank sign' : TEMPLATES[t.type].name, t.doc)}>
                      <Thumb doc={t.doc} />
                      <span className="words"><b>{TEMPLATES[t.type].name}</b><small>{TEMPLATES[t.type].line}</small></span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {found.length > 0 && (
            <section>
              <h3>{country === 'uk' ? 'Official signs' : 'Ready-drawn signs'}</h3>
              {country === 'us' && <p className="hint">Community drawings, not yet checked against the MUTCD.</p>}
              <ul className="grid signs">
                {found.slice(0, limit).map((e) => (
                  <li key={e[0]} className="card">
                    <button type="button" className="plate" onClick={() => openSign(e)}>
                      <Thumb id={e[0]} />
                      <span className="words"><b>{e[3]}</b><small>{country === 'uk' && !e[2].startsWith('dft-') ? `Unofficial drawing · ${e[4]}` : e[4]}</small></span>
                    </button>
                  </li>
                ))}
              </ul>
              {found.length > limit && <button type="button" className="btn more" onClick={() => setLimit(limit + PAGE)}>Show more ({found.length - limit} left)</button>}
            </section>
          )}

          {!found.length && !templates.length && (
            <div className="none">
              <p>No sign matches “{query.trim()}” here.</p>
              <button type="button" className="btn" onClick={() => { setSection('all'); if (!at) setQuery(''); }}>{at ? 'Search all signs' : 'Clear the search'}</button>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

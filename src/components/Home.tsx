'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import type { Doc } from '@/engine/model';
import { findSigns } from '@/engine/official';
import { entryById, type Entry } from '@/engine/picture';
import { useAccount } from '@/lib/account';
import { ago, blankDoc, kindOf, libraryDoc, libraryName, signsIn, templateDoc, type Country } from '@/lib/catalog';
import { adoptOld, createDesign, DESIGNS_EVENT, listDesigns, readPrefs, removeDesign, revive, saveDesign, writePrefs, type Design } from '@/lib/designs';
import { Flag, STANDARD } from './Flag';
import { Icon } from './Icon';
import { Modal } from './Modal';
import { Nav } from './Nav';
import { Thumb } from './Thumb';

interface Tile { name: string; to?: string; id?: string; doc?: Doc }

/** The starting points under "Start a new sign". Each picture is a real sign of that sort. */
const tiles = (country: Country): Tile[] => (country === 'uk'
  ? [
    { name: 'Blank square' },
    { name: 'Direction', to: 'direction', doc: templateDoc('uk', 'flag') },
    { name: 'Motorway', to: 'motorway', id: 'uk-dft-motorway-signs-17' },
    { name: 'Road works', to: 'works', id: 'uk-dft-speed-limit-signs-17' },
    { name: 'Warning', to: 'warning', id: 'uk-dft-warning-signs-96' },
    { name: 'Speed and rules', to: 'rules', id: 'uk-dft-speed-limit-signs-2' },
    { name: 'Parking and info', to: 'parking', id: 'uk-dft-on-street-parking-22' },
  ]
  : [
    { name: 'Blank square' },
    { name: 'Direction', to: 'direction', doc: templateDoc('us', 'guide') },
    { name: 'Road works', to: 'works', id: 'us-warning-277' },
    { name: 'Warning', to: 'warning', id: 'us-warning-188' },
    { name: 'Speed and rules', to: 'rules', doc: templateDoc('us', 'speed') },
    { name: 'School', to: 'school', id: 'us-school-0' },
    { name: 'Information', to: 'information', id: 'us-informational-1' },
  ]);

const hello = (hour: number) => (hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening');

export default function Home() {
  const router = useRouter();
  const { who } = useAccount();
  const [country, setCountry] = useState<Country>(() => readPrefs().country);
  const [designs, setDesigns] = useState<Design[]>(() => { adoptOld(); return listDesigns(); });
  const [all, setAll] = useState(false);
  const [query, setQuery] = useState('');
  const [deleted, setDeleted] = useState<Design | null>(null);
  const [asking, setAsking] = useState(false);

  useEffect(() => {
    const read = () => setDesigns(listDesigns());
    window.addEventListener(DESIGNS_EVENT, read);
    window.addEventListener('storage', read);
    return () => { window.removeEventListener(DESIGNS_EVENT, read); window.removeEventListener('storage', read); };
  }, []);
  useEffect(() => {
    if (!deleted) return;
    const t = setTimeout(() => setDeleted(null), 8000);
    return () => clearTimeout(t);
  }, [deleted]);

  const docs = useMemo(() => new Map(designs.map((d) => [d.id, revive(d.doc)])), [designs]);
  const starts = useMemo(() => tiles(country), [country]);
  const found = useMemo(() => {
    if (!query.trim()) return [];
    return findSigns(signsIn(country).map((e) => ({ code: e[3], name: e[4], e })), query).map((v) => v.e);
  }, [query, country]);

  const open = (name: string, doc: Doc) => router.push(`/design/?id=${createDesign(name, doc).id}`);
  const openSign = (e: Entry) => open(libraryName(e), libraryDoc(e));
  const pickCountry = (c: Country) => { setCountry(c); writePrefs({ country: c }); setQuery(''); };
  const bin = (d: Design) => { removeDesign(d.id); setDeleted(d); };
  const putBack = () => { if (deleted) saveDesign({ ...deleted, updated: Date.now() }); setDeleted(null); };

  const first = who?.name?.trim().split(/\s+/)[0];
  const recent = all ? designs : designs.slice(0, 4);

  return (
    <div className="pg">
      <Nav active="home" />
      <main className="home">
        <header className="hero">
          <span className="ht" aria-hidden="true"><i /><i /><i /></span>
          <h1>{hello(new Date().getHours())}{first ? `, ${first}` : ''}</h1>
          <div className="for">
            <span className="cap">Signs for</span>
            <div className="seg" role="group" aria-label="Country">
              {(['uk', 'us'] as const).map((c) => (
                <button key={c} type="button" className="withflag" aria-pressed={country === c} onClick={() => pickCountry(c)}><Flag country={c} height={16} />{STANDARD[c].name}</button>
              ))}
            </div>
            <span className="hint">{country === 'uk' ? 'Follows TSRGD 2016' : 'MUTCD check still to be done'}</span>
          </div>
        </header>

        {designs.length > 0 && (
          <section aria-labelledby="recent">
            <div className="head">
              <h2 id="recent">Recent signs</h2>
              {designs.length > 4 && <button type="button" className="btn small" onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${designs.length}`}</button>}
            </div>
            <ul className="grid recent">
              {recent.map((d) => (
                <li key={d.id} className="card">
                  <Link href={`/design/?id=${d.id}`} className="plate">
                    <Thumb doc={docs.get(d.id)!} />
                    <span className="words"><b>{d.name}</b><small>{d.doc.country.toUpperCase()} · {kindOf(docs.get(d.id)!)} · {ago(d.updated)}</small></span>
                  </Link>
                  <button type="button" className="ib bin" aria-label={`Delete ${d.name}`} title="Delete" onClick={() => bin(d)}><Icon name="bin" size={16} /></button>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section aria-labelledby="start">
          <div className="head">
            <h2 id="start">Start a new sign</h2>
            <label className="search">
              <Icon name="search" size={17} />
              <input type="search" aria-label={`Search every ${country.toUpperCase()} sign`} placeholder={`Search every ${country.toUpperCase()} sign`} value={query} onChange={(e) => setQuery(e.target.value)} />
            </label>
          </div>
          {query.trim() ? (
            <>
              <ul className="grid signs">
                {found.slice(0, 12).map((e) => (
                  <li key={e[0]} className="card">
                    <button type="button" className="plate" onClick={() => openSign(e)}>
                      <Thumb id={e[0]} />
                      <span className="words"><b>{e[3]}</b><small>{e[4]}</small></span>
                    </button>
                  </li>
                ))}
              </ul>
              {!found.length && <p>No sign matches “{query.trim()}”. Try a shorter word or the sign number.</p>}
              {found.length > 12 && <Link className="btn" href={`/library/?q=${encodeURIComponent(query.trim())}`}>See all {found.length} in the Library</Link>}
            </>
          ) : (
            <ul className="grid starts">
              {starts.map((t) => {
                const inside = (
                  <>
                    {t.to ? <Thumb doc={t.doc} id={t.id} /> : <span className="thumb"><span className="blank"><Icon name="plus" size={30} /></span></span>}
                    <span className="words"><b>{t.name}</b></span>
                  </>
                );
                return (
                  <li key={t.name} className="card">
                    {t.to
                      ? <Link className="plate" href={`/library/?c=${t.to}`}>{inside}</Link>
                      : <button type="button" className="plate" onClick={() => setAsking(true)}>{inside}</button>}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </main>
      {asking && (
        <Modal title="New blank sign" onClose={() => setAsking(false)}>
          <p className="ask">Which rules does it follow?</p>
          <div className="rules2">
            {(['uk', 'us'] as const).map((c) => (
              <button key={c} type="button" className="rule" onClick={() => { writePrefs({ country: c }); open('Blank sign', blankDoc(c)); }}>
                <Flag country={c} height={34} />
                <b>{STANDARD[c].rules}</b>
                <small>{STANDARD[c].name}</small>
              </button>
            ))}
          </div>
        </Modal>
      )}
      {deleted && (
        <div className="toast" role="status">
          <span>Deleted {deleted.name}</span>
          <button type="button" className="btn small" onClick={putBack}>Put it back</button>
        </div>
      )}
    </div>
  );
}

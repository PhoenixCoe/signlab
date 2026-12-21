/** The first screen: find an official sign, start a new one, or carry on. Every picture is a real sign. */
import { useEffect, useMemo, useState } from 'react';
import { build, SIGN_TYPES } from '../engine/layout';
import { defaultDoc, freeStart, type Doc } from '../engine/model';
import { byCode, findSigns, loadArtwork, OFFICIAL, type Official } from '../engine/official';
import { sceneToSvg } from '../engine/scene';
import { loadBundled } from '../fontStore';
import { useArtwork } from './art';
import { svgUrl } from './Board';
import { pickSign } from './OfficialEditor';

const COMMON = ['601.1', '602', '616', '670V30', '611.1', '545', '544', '7001', '801', '642'];
const SHOWN = 30;

/** A new drawing of one type, with every field at its starting value. UK signs start in English. */
export function newDoc(current: Doc, type: string): Doc {
  const start = defaultDoc();
  if (type === 'free') {
    const free = freeStart(current.country === 'us' ? 'in' : 'mm');
    return current.country === 'uk' ? { ...current, uk: { ...current.uk, type: 'free' }, free } : { ...current, us: { ...current.us, type: 'free' }, free };
  }
  if (type === 'custom') return current.country === 'uk' ? { ...current, uk: { ...start.uk, type: 'custom' }, custom: start.custom } : { ...current, us: { ...start.us, type: 'custom' }, custom: start.custom };
  return current.country === 'uk'
    ? { ...current, uk: { ...start.uk, lang: 'en', type: type as Doc['uk']['type'] } }
    : { ...current, us: { ...start.us, type: type as Doc['us']['type'] } };
}

const picture = (doc: Doc) => svgUrl(sceneToSvg(build(doc, true)));

export function Home({ doc, hasWork, ready, onNew, onSign, onContinue, onLibrary }: {
  doc: Doc; hasWork: boolean; ready: number;
  onNew: (type: string) => void; onSign: (id: string) => void; onContinue: () => void; onLibrary: () => void;
}) {
  const uk = doc.country === 'uk';
  const [query, setQuery] = useState('');
  const [loaded, setLoaded] = useState(0);

  const found = useMemo(() => (query.trim() ? findSigns(OFFICIAL, query) : COMMON.map(byCode).filter((s): s is Official => !!s)), [query]);
  const shown = found.slice(0, SHOWN);
  const { svgOf } = useArtwork(shown.map((s): [string, string, string] => [s.id, 'uk', s.category]));

  // The pictures on the type buttons need one official sign and one extra script.
  useEffect(() => {
    void Promise.allSettled([loadArtwork([byCode('545')!.id]), loadBundled('noto-arabic')]).then(() => setLoaded((v) => v + 1));
  }, []);

  const types = useMemo(() => SIGN_TYPES[doc.country].map(([type, label]) => {
    const sample = newDoc(doc, type);
    if (type === 'official') sample.uk.official = { ...pickSign(byCode('545')!.id), plate: 0 };
    if (type === 'custom') sample.custom = { ...sample.custom, xh: 100, lines: [
      { text: 'مطار', font: 'noto-arabic', size: 1, dir: 'rtl', lang: 'ar' },
      { text: 'Airport', font: 'transport-medium', size: 1, dir: 'ltr', lang: 'en' },
    ] };
    return { type, label: type === 'free' ? 'Make your own, no rules' : type === 'custom' ? 'Other scripts' : type === 'official' ? 'Warning, speed, parking and more' : label, src: picture(sample) };
  }), [doc.country, loaded, ready]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <main className="home">
      {hasWork && (
        <button type="button" className="carry" onClick={onContinue}>
          <img src={picture(doc)} alt="" />
          <span><b>Carry on</b> with the sign you were working on</span>
        </button>
      )}

      <h2>New {uk ? 'UK' : 'US'} sign</h2>
      <ul className="kinds">
        {types.map((t) => (
          <li key={t.type}><button type="button" onClick={() => onNew(t.type)}><img src={t.src} alt="" /><span>{t.label}</span></button></li>
        ))}
      </ul>

      {uk ? (
        <>
          <h2>Official signs</h2>
          <input className="field find" type="search" aria-label="Find an official sign" placeholder={`Search ${OFFICIAL.length} signs: “no entry”, “children”, “616”`} value={query} onChange={(e) => setQuery(e.target.value)} />
          <ul className="signs">
            {shown.map((s) => (
              <li key={s.id}>
                <button type="button" onClick={() => onSign(s.id)}>
                  {svgOf([s.id, 'uk', s.category]) ? <img src={svgUrl(svgOf([s.id, 'uk', s.category])!)} alt="" /> : <i />}
                  <span><b>{s.code}</b> {s.name}</span>
                </button>
              </li>
            ))}
          </ul>
          {!shown.length && <p>No sign matches “{query}”. Try a shorter word or the diagram number.</p>}
          {found.length > SHOWN && <p>{found.length - SHOWN} more match. Type another word to narrow them.</p>}
          <button type="button" className="btn" onClick={onLibrary}>See them all by category</button>
        </>
      ) : (
        <>
          <h2>US sign artwork</h2>
          <p>Ready-drawn MUTCD signs to download.</p>
          <button type="button" className="btn" onClick={onLibrary}>Open the library</button>
        </>
      )}
    </main>
  );
}

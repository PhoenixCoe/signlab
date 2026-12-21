import { useEffect, useMemo, useState } from 'react';
import { build, resolve, SIGN_TYPES, typeLabel } from './engine/layout';
import { artworkFor, hasArtwork, loadArtwork, officialFor } from './engine/official';
import { defaultDoc, type Doc, type UkDoc, type UkType, type UsDoc, type UsType } from './engine/model';
import { BUNDLED, loadBundled, restoreFonts, type UserFont } from './fontStore';
import { audit } from './lint/audit';
import { Alphabets } from './ui/Alphabets';
import { Board } from './ui/Board';
import { Seg, Select } from './ui/controls';
import { CustomEditor } from './ui/CustomEditor';
import { ExportDialog } from './ui/ExportDialog';
import { useHistory } from './ui/history';
import { Home, newDoc } from './ui/Home';
import { Library } from './ui/Library';
import { OfficialEditor, pickSign } from './ui/OfficialEditor';
import { RulePanel } from './ui/RulePanel';
import { Rules } from './ui/Rules';
import { UkEditor } from './ui/UkEditor';
import { UsEditor } from './ui/UsEditor';

type Tab = 'home' | 'design' | 'library' | 'rules';
const TABS: [Tab, string][] = [['home', 'Home'], ['design', 'Design'], ['library', 'Sign library'], ['rules', 'Rules']];

/** Work in progress is kept in this browser. Private windows may refuse, which is fine. */
function load(): { doc: Doc; strict: boolean; saved: boolean } {
  const start = defaultDoc();
  try {
    const saved = JSON.parse(localStorage.getItem('signlab') ?? 'null');
    if (!saved?.doc) return { doc: start, strict: true, saved: false };
    const d = saved.doc as Doc;
    return {
      doc: {
        country: d.country === 'us' ? 'us' : 'uk',
        uk: { ...start.uk, ...d.uk, official: { ...start.uk.official, ...d.uk?.official } }, us: { ...start.us, ...d.us }, custom: { ...start.custom, ...d.custom },
      },
      strict: saved.strict !== false,
      saved: true,
    };
  } catch {
    return { doc: start, strict: true, saved: false };
  }
}

export function App() {
  const [initial] = useState(load);
  const { value: doc, set: setDoc, undo, redo, canUndo, canRedo } = useHistory<Doc>(initial.doc);
  const [strict, setStrict] = useState(initial.strict);
  const [tab, setTab] = useState<Tab>('home');
  const [hasWork, setHasWork] = useState(initial.saved);
  const openDesign = () => { setHasWork(true); setTab('design'); };
  const [fonts, setFonts] = useState<UserFont[]>([]);
  const [fontsReady, setFontsReady] = useState(0);
  const [fontError, setFontError] = useState('');
  const [exporting, setExporting] = useState(false);
  const bump = () => setFontsReady((v) => v + 1);

  useEffect(() => { void restoreFonts().then((f) => { setFonts(f); bump(); }); }, []);
  useEffect(() => {
    if (!hasWork && !canUndo) return;
    try { localStorage.setItem('signlab', JSON.stringify({ doc, strict })); } catch { /* storage refused */ }
  }, [doc, strict, hasWork, canUndo]);

  // Ctrl or Cmd with Z undoes; with Shift, or with Y, redoes.
  useEffect(() => {
    if (tab !== 'design') return;
    const key = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (!(e.metaKey || e.ctrlKey) || (k !== 'z' && k !== 'y')) return;
      e.preventDefault();
      if (k === 'y' || e.shiftKey) redo(); else undo();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [tab, undo, redo]);

  // Bundled script fonts are fetched when a sign first asks for one.
  const wanted = [...new Set([...doc.custom.lines.map((l) => l.font), doc.uk.second.font])].filter((k) => k in BUNDLED).join(' ');
  useEffect(() => {
    if (!wanted) return;
    Promise.all(wanted.split(' ').map(loadBundled)).then(() => { setFontError(''); bump(); }, (e: Error) => setFontError(e.message));
  }, [wanted]);

  // Official artwork is fetched when a sign needs it.
  const needed = doc.country === 'uk' && doc.uk.type === 'official' ? artworkFor(doc.uk.official).filter((id) => !hasArtwork(id)).join(' ') : '';
  useEffect(() => {
    if (!needed) return;
    loadArtwork(needed.split(' ')).then(bump, () => setFontError('The sign artwork could not be loaded. Reload the page to try again.'));
  }, [needed]);

  const country = doc.country;
  const type = country === 'uk' ? doc.uk.type : doc.us.type;
  const real = useMemo(() => resolve(doc), [doc]);
  const built = useMemo(() => build(real, strict), [real, strict, fontsReady]); // eslint-disable-line react-hooks/exhaustive-deps
  const issues = useMemo(() => audit(real, built, strict), [real, built, strict]);

  const setUk = (c: Partial<UkDoc>) => setDoc((d) => ({ ...d, uk: { ...d.uk, ...c } }));
  const setUs = (c: Partial<UsDoc>) => setDoc((d) => ({ ...d, us: { ...d.us, ...c } }));
  const setType = (t: string) => (country === 'uk' ? setUk({ type: t as UkType }) : setUs({ type: t as UsType }));

  const scripts = [
    ...Object.entries(BUNDLED).map(([k, v]) => [k, v.label] as const),
    ...fonts.filter((f) => f.role === 'script').map((f) => [f.key, f.name] as const),
  ];
  const allFonts = [
    ['transport-medium', 'Transport Medium'] as const,
    ['transport-heavy', 'Transport Heavy'] as const,
    ['motorway', 'Motorway'] as const,
    ...scripts,
  ];

  const mmW = built.w * built.unitMm, mmH = built.h * built.unitMm;
  const title: [string, string][] = [
    ['Drawing', typeLabel(doc)],
    ['Standard', type === 'custom' ? 'None (UK geometry)' : country === 'uk' ? 'TSRGD 2016' : 'MUTCD 11th Ed'],
    ...(type === 'custom' ? [['x-height', `${doc.custom.xh} mm`] as [string, string]]
      : country === 'uk' && type === 'official' ? [['Diagram', officialFor(doc.uk.official).code]] as [string, string][]
      : country === 'uk' ? [['x-height', `${real.uk.xh} mm`], ['Stroke width', `${real.uk.xh / 4} mm`]] as [string, string][]
        : [['Capitals', `${+(built.facts?.capHeight ?? 0).toFixed(2)} in`] as [string, string]]),
    ['Area', country === 'us' && type !== 'custom' ? `${((built.w * built.h) / 144).toFixed(2)} sq ft` : `${((mmW * mmH) / 1e6).toFixed(2)} m²`],
  ];

  return (
    <div className="app">
      <header className="bar">
        <h1 className="mark"><button type="button" onClick={() => setTab('home')}>SignLab</button></h1>
        <nav className="tabs">
          {TABS.map(([v, text]) => <button type="button" key={v} aria-pressed={tab === v} onClick={() => setTab(v)}>{text}</button>)}
        </nav>
        <Seg label="Standard" value={country} onChange={(c) => setDoc((d) => ({ ...d, country: c }))} options={[['uk', 'UK (TSRGD)'], ['us', 'US (MUTCD)']]} />
        <button type="button" className="btn" onClick={() => { openDesign(); setExporting(true); }}>Export</button>
      </header>

      {tab === 'home' && (
        <Home doc={real} hasWork={hasWork} ready={fontsReady} onContinue={openDesign} onLibrary={() => setTab('library')}
          onNew={(t) => { setDoc((d) => newDoc(d, t)); setStrict(true); openDesign(); }}
          onSign={(id) => { setUk({ type: 'official', official: pickSign(id) }); openDesign(); }} />
      )}

      {tab === 'design' && (
        <main className="work">
          <aside className="side left" aria-label="Sign settings">
            <div className="pad">
              <Select label="Type" value={type} options={SIGN_TYPES[country]} onChange={setType} />
            </div>
            {fontError && <p className="alert" role="alert">{fontError}</p>}
            {type === 'custom' ? <CustomEditor doc={doc.custom} set={(c) => setDoc((d) => ({ ...d, custom: { ...d.custom, ...c } }))} fontOptions={allFonts} />
              : country === 'uk' && type === 'official' ? <OfficialEditor doc={doc.uk} set={setUk} strict={strict} setStrict={setStrict} />
              : country === 'uk' ? <UkEditor doc={doc.uk} set={setUk} strict={strict} setStrict={setStrict} fontOptions={scripts} />
                : <UsEditor doc={doc.us} set={setUs} strict={strict} setStrict={setStrict} />}
            <Alphabets fonts={fonts} onChange={(f) => { setFonts(f); bump(); }} />
            <button type="button" className="btn add" onClick={() => { setDoc(() => ({ ...defaultDoc(), country })); setStrict(true); }}>Start again</button>
          </aside>
          <Board built={built} title={title} history={{ undo, redo, canUndo, canRedo }} />
          <RulePanel issues={issues} built={built} country={type === 'custom' ? (doc.custom.scheme.startsWith('us') ? 'us' : 'uk') : country} />
        </main>
      )}
      {tab === 'library' && <Library country={country} onOpen={(id) => { setUk({ type: 'official', official: pickSign(id) }); openDesign(); }} />}
      {tab === 'rules' && <Rules country={country} />}
      {exporting && <ExportDialog doc={real} built={built} issues={issues} strict={strict} onStrict={setStrict} onClose={() => setExporting(false)} />}
    </div>
  );
}

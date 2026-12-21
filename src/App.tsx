import { useEffect, useMemo, useRef, useState } from 'react';
import { build, resolve, SIGN_TYPES, typeLabel } from './engine/layout';
import { artworkFor, hasArtwork, loadArtwork, officialFor } from './engine/official';
import { newId } from './engine/free';
import { fontsWanted } from './engine/own';
import { defaultDoc, type Doc, type FreeDoc, type FreeItem, type UkDoc, type UkType, type UsDoc, type UsType } from './engine/model';
import { BUNDLED, loadBundled, restoreFonts, type UserFont } from './fontStore';
import { SHIPPED_FONTS, SHIPPED_IDS } from './engine/builtin';
import { audit } from './lint/audit';
import { Alphabets } from './ui/Alphabets';
import { Board } from './ui/Board';
import { OpenGroup, Seg, Select } from './ui/controls';
import { CustomEditor } from './ui/CustomEditor';
import { ExportDialog } from './ui/ExportDialog';
import type { CanvasEdit } from './ui/Canvas';
import { FreeEditor, itemName, type FreeActions } from './ui/FreeEditor';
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
        uk: { ...start.uk, ...d.uk, official: { ...start.uk.official, ...d.uk?.official } }, us: { ...start.us, ...d.us }, custom: { ...start.custom, ...d.custom }, free: { ...start.free, ...d.free },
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
  const wanted = fontsWanted(doc).filter((k) => k in BUNDLED).join(' ');
  useEffect(() => {
    if (!wanted) return;
    Promise.all(wanted.split(' ').map(loadBundled)).then(() => { setFontError(''); bump(); }, (e: Error) => setFontError(e.message));
  }, [wanted]);

  // Official artwork is fetched when a sign needs it.
  const type = doc.country === 'uk' ? doc.uk.type : doc.us.type;
  const needed = (type === 'free' ? doc.free.items.map((i) => i.sign).filter(Boolean)
    : doc.country === 'uk' && doc.uk.type === 'official' ? artworkFor(doc.uk.official) : []).filter((id) => !hasArtwork(id)).join(' ');
  useEffect(() => {
    if (!needed) return;
    loadArtwork(needed.split(' ')).then(bump, () => setFontError('The sign artwork could not be loaded. Reload the page to try again.'));
  }, [needed]);

  const country = doc.country;
  const real = useMemo(() => resolve(doc, strict), [doc, strict]);
  const built = useMemo(() => build(real, strict), [real, strict, fontsReady]); // eslint-disable-line react-hooks/exhaustive-deps
  const issues = useMemo(() => audit(real, built, strict), [real, built, strict]);

  const setUk = (c: Partial<UkDoc>) => setDoc((d) => ({ ...d, uk: { ...d.uk, ...c } }));
  const setUs = (c: Partial<UsDoc>) => setDoc((d) => ({ ...d, us: { ...d.us, ...c } }));
  // The free design: what is picked, and the ways of changing it.
  const [picked, setPicked] = useState('');
  const setFree = (c: Partial<FreeDoc>) => setDoc((d) => ({ ...d, free: { ...d.free, ...c } }));
  const setItems = (change: (items: FreeItem[]) => FreeItem[]) => setDoc((d) => ({ ...d, free: { ...d.free, items: change(d.free.items) } }));
  const actions: FreeActions = {
    patch: (id, c) => setItems((l) => l.map((i) => (i.id === id ? { ...i, ...c } : i))),
    add: (item) => { setItems((l) => [...l, item]); setPicked(item.id); },
    remove: (id) => { setItems((l) => l.filter((i) => i.id !== id)); setPicked(''); },
    duplicate: (id) => {
      const from = doc.free.items.find((i) => i.id === id);
      if (!from) return;
      const off = Math.min(doc.free.w, doc.free.h) * 0.05;
      actions.add({ ...from, id: newId(), x: Math.round(from.x + off), y: Math.round(from.y + off) });
    },
    restack: (id, by) => setItems((l) => {
      const at = l.findIndex((i) => i.id === id), to = at + by;
      if (at < 0 || to < 0 || to >= l.length) return l;
      const next = [...l];
      [next[at], next[to]] = [next[to], next[at]];
      return next;
    }),
  };
  const sizing = useRef<FreeItem | null>(null);
  const edit: CanvasEdit = {
    selected: picked, onSelect: setPicked, onRemove: actions.remove, onDuplicate: actions.duplicate,
    onMove: (id, x, y) => actions.patch(id, { x, y }),
    onTurn: (id, rot) => actions.patch(id, { rot }),
    onSize: (id, fx, fy, start) => {
      if (start || sizing.current?.id !== id) sizing.current = doc.free.items.find((i) => i.id === id) ?? null;
      const from = sizing.current;
      if (!from) return;
      const round = (v: number) => (doc.free.unit === 'in' ? Math.round(v * 20) / 20 : Math.round(v));
      const grow = (v: number, f: number) => Math.max(doc.free.unit === 'in' ? 0.25 : 5, round(v * f));
      actions.patch(id, from.kind === 'text' ? { h: grow(from.h, fy) } : from.kind === 'sign' ? { w: grow(from.w, Math.max(fx, fy)) } : { w: grow(from.w, fx), h: grow(from.h, fy) });
    },
  };

  // Clicking part of a rules-built sign brings up its box in the panel and puts the cursor in it.
  const [part, setPart] = useState('');
  const [openGroup, setOpenGroup] = useState<string | null>(null);
  const [jumps, setJumps] = useState(0);
  const panel = useRef<HTMLElement>(null);
  const folding = { open: openGroup, toggle: (field: string) => { setOpenGroup(field); setPart(field); } };
  const pickPart = (field: string) => {
    setPart(field);
    if (/^(rows|exits|junction|confirm\.dests|shields|lines)\./.test(field)) setOpenGroup(field);
    setJumps((n) => n + 1);
  };
  // Runs once the panel has unfolded, so that the box to type in is there to be found.
  useEffect(() => {
    const at = jumps ? panel.current?.querySelector<HTMLElement>(`[data-field="${part}"]`) : null;
    if (!at) return;
    // Wording first: that is what people click a sign to change.
    const input = ['textarea', 'input:not([type])', 'input, select'].map((q) => at.querySelector<HTMLElement>(q)).find(Boolean);
    input?.focus({ preventScroll: true });
    at.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    at.classList.remove('flash');
    void at.offsetWidth; // restarts the highlight when the same part is clicked again
    at.classList.add('flash');
  }, [jumps]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setPart(''); setOpenGroup(null); }, [type, country]);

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
  // A free design may use every alphabet that ships, American ones included.
  const freeFonts = [...SHIPPED_IDS.map((id) => [id, SHIPPED_FONTS[id].label] as const), ...scripts];
  // Each part of a rules-built sign may be re-lettered, but only once the lock is off.
  const letterings = strict ? null : freeFonts;

  const mmW = built.w * built.unitMm, mmH = built.h * built.unitMm;
  const title: [string, string][] = [
    ['Drawing', typeLabel(doc)],
    ['Standard', type === 'free' ? 'None' : type === 'custom' ? 'None (UK geometry)' : country === 'uk' ? 'TSRGD 2016' : 'MUTCD 11th Ed'],
    ...(type === 'free' ? [['Units', doc.free.unit === 'in' ? 'Inches' : 'Millimetres'] as [string, string]]
      : type === 'custom' ? [['x-height', `${doc.custom.xh} mm`] as [string, string]]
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
          <OpenGroup.Provider value={folding}>
          <aside className="side left" aria-label="Sign settings" ref={panel}>
            <div className="pad">
              <Select label="Type" value={type} options={SIGN_TYPES[country]} onChange={setType} />
            </div>
            {fontError && <p className="alert" role="alert">{fontError}</p>}
            {type === 'free' ? <FreeEditor doc={doc.free} set={setFree} selected={picked} onSelect={setPicked} actions={actions} fontOptions={freeFonts} />
              : type === 'custom' ? <CustomEditor doc={doc.custom} set={(c) => setDoc((d) => ({ ...d, custom: { ...d.custom, ...c } }))} fontOptions={allFonts} />
              : country === 'uk' && type === 'official' ? <OfficialEditor doc={doc.uk} set={setUk} strict={strict} setStrict={setStrict} letterings={letterings} />
              : country === 'uk' ? <UkEditor doc={doc.uk} set={setUk} strict={strict} setStrict={setStrict} fontOptions={scripts} letterings={letterings} />
                : <UsEditor doc={doc.us} set={setUs} strict={strict} setStrict={setStrict} letterings={letterings} />}
            <Alphabets fonts={fonts} onChange={(f) => { setFonts(f); bump(); }} />
            <button type="button" className="btn add" onClick={() => { setDoc(() => ({ ...defaultDoc(), country })); setStrict(true); }}>Start again</button>
          </aside>
          </OpenGroup.Provider>
          <Board built={built} title={title} history={{ undo, redo, canUndo, canRedo }}
            edit={type === 'free' ? edit : undefined} names={(id) => itemName(doc.free.items.find((i) => i.id === id))}
            part={part} onPart={type === 'free' ? undefined : pickPart} />
          <RulePanel issues={issues} built={built} country={type === 'custom' ? (doc.custom.scheme.startsWith('us') ? 'us' : 'uk') : country} />
        </main>
      )}
      {tab === 'library' && <Library country={country} onOpen={(id) => { setUk({ type: 'official', official: pickSign(id) }); openDesign(); }} />}
      {tab === 'rules' && <Rules country={country} />}
      {exporting && <ExportDialog doc={real} built={built} issues={issues} strict={strict} onStrict={setStrict} onClose={() => setExporting(false)} />}
    </div>
  );
}

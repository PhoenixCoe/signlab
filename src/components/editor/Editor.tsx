'use client';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BUNDLED, loadBundled, restoreFonts, type UserFont } from '@/fontStore';
import { SHIPPED_FONTS, SHIPPED_IDS } from '@/engine/builtin';
import { build, resolve } from '@/engine/layout';
import type { Doc } from '@/engine/model';
import { artworkFor, hasArtwork, loadArtwork, officialById } from '@/engine/official';
import { fontsWanted } from '@/engine/own';
import { hasPicture, loadPicture } from '@/engine/picture';
import { audit } from '@/lint/audit';
import { addItem, clearSpot, makeAdded, type Spec } from '@/lib/add';
import { changes } from '@/lib/changes';
import { getDesign, readPrefs, saveDesign, writePrefs, type Design } from '@/lib/designs';
import { editsOf, partPanel, typeOf, usesOwn, type Options } from '@/lib/fields';
import { loadSignFonts } from '@/lib/fonts';
import { useHistory } from '@/lib/history';
import { Icon } from '../Icon';
import { Nav } from '../Nav';
import { Alphabets } from './Alphabets';
import { Canvas, type TextField } from './Canvas';
import { ExportDialog } from './ExportDialog';
import { Inspector } from './Inspector';
import { Palette } from './Palette';

type Panel = 'edit' | 'add' | 'layers' | 'rules';

function Sheet({ design }: { design: Design }) {
  const { value: doc, set: change, undo, redo, canUndo, canRedo } = useHistory<Doc>(design.doc);
  const [name, setName] = useState(design.name);
  const [selected, setSelected] = useState('');
  const [zoom, setZoom] = useState(1);
  const [snap, setSnap] = useState(() => readPrefs().snap);
  const [panel, setPanel] = useState<Panel>('edit');
  const [tab, setTab] = useState<'add' | 'layers'>('add');
  const [fonts, setFonts] = useState<UserFont[]>([]);
  const [loaded, setLoaded] = useState(0);
  const [trouble, setTrouble] = useState('');
  const [exporting, setExporting] = useState(false);
  const [fontBox, setFontBox] = useState(false);
  const [typeNew, setTypeNew] = useState(false);
  const bump = useCallback(() => setLoaded((v) => v + 1), []);

  useEffect(() => { void restoreFonts().then((f) => { setFonts(f); bump(); }); }, [bump]);

  // Script fonts and official artwork are fetched when the sign first asks for them.
  const scripts = fontsWanted(doc).filter((k) => k in BUNDLED).join(' ');
  useEffect(() => {
    if (!scripts) return;
    Promise.all(scripts.split(' ').map(loadBundled)).then(bump, (e: Error) => setTrouble(e.message));
  }, [scripts, bump]);
  const type = typeOf(doc);
  const placed = [...(type === 'free' && !doc.picture ? doc.free.items : []), ...editsOf(doc).added].filter((i) => i.kind === 'sign').map((i) => i.sign);
  const wantArt = [...placed.filter((id) => officialById(id)), ...(doc.country === 'uk' && doc.uk.type === 'official' && !doc.picture ? artworkFor(doc.uk.official) : [])].filter((id) => !hasArtwork(id)).join(' ');
  const wantPictures = [...placed.filter((id) => !officialById(id)), ...(doc.picture ? [doc.picture.id] : [])].filter((id) => !hasPicture(id)).join(' ');
  useEffect(() => {
    if (!wantArt && !wantPictures) return;
    Promise.all([loadArtwork(wantArt ? wantArt.split(' ') : []), ...(wantPictures ? wantPictures.split(' ').map(loadPicture) : [])])
      .then(bump, () => setTrouble('The sign artwork could not be loaded. Reload the page to try again.'));
  }, [wantArt, wantPictures, bump]);

  const strict = !usesOwn(doc);
  const real = useMemo(() => resolve(doc, strict), [doc, strict]);
  const built = useMemo(() => build(real, strict), [real, strict, loaded]); // eslint-disable-line react-hooks/exhaustive-deps
  const issues = useMemo(() => audit(real, built, strict), [real, built, strict]);
  const departures = useMemo(() => changes(doc), [doc]);

  const letterings: Options = [
    ...SHIPPED_IDS.map((id) => [id, SHIPPED_FONTS[id].label] as const),
    ...Object.entries(BUNDLED).map(([k, v]) => [k, v.label] as const),
    ...fonts.filter((f) => f.role === 'script').map((f) => [f.key, f.name] as const),
  ];
  const words = (selected ? partPanel({ built, fonts: letterings }, doc, selected)?.fields ?? [] : []).filter((f): f is TextField => f.t === 'text' && !!f.prop);

  // Saved in this browser as it changes.
  const first = useRef({ doc: design.doc, name: design.name });
  useEffect(() => {
    if (doc === first.current.doc && name === first.current.name) return;
    first.current = { doc, name };
    const t = setTimeout(() => {
      if (!saveDesign({ ...design, name: name.trim() || 'Untitled sign', doc, updated: Date.now() })) setTrouble('This browser is not letting the sign be saved. Export it before you leave.');
    }, 250);
    return () => clearTimeout(t);
  }, [doc, name, design]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (!(e.metaKey || e.ctrlKey) || (k !== 'z' && k !== 'y') || (e.target as HTMLElement).closest('[data-own-undo]')) return;
      e.preventDefault();
      if (k === 'y' || e.shiftKey) redo(); else undo();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [undo, redo]);

  // A change of sign type leaves nothing picked.
  useEffect(() => setSelected(''), [type, doc.country]);

  const pick = (key: string) => { setSelected(key); if (key) setPanel('edit'); };
  const add = (spec: Spec, at?: { x: number; y: number }) => {
    const made = makeAdded(doc, built, spec, at);
    const item = at ? made : clearSpot(doc, built, made);
    change((d) => addItem(d, item));
    pick(item.id);
    if (spec.kind === 'text') setTypeNew(true);
  };
  // New text is ready to type over at once.
  useEffect(() => {
    if (!typeNew) return;
    const box = document.querySelector<HTMLTextAreaElement>('.side.r textarea[data-prop="text"]');
    box?.focus(); box?.select();
    setTypeNew(false);
  }, [typeNew, selected]);

  const own = !doc.picture && (type === 'custom' || type === 'free');
  const standard = doc.picture ? 'the drawing' : doc.country === 'uk' ? 'TSRGD' : 'MUTCD';
  const fails = own ? 0 : issues.filter((i) => i.level === 'fail').length;
  const wrong = departures.length + fails;
  const showRules = () => {
    setSelected('');
    setPanel('rules');
    requestAnimationFrame(() => document.getElementById('rule-check')?.scrollIntoView({ block: 'start', behavior: 'smooth' }));
  };

  const mm = (v: number) => Math.round(v * built.unitMm).toLocaleString('en-GB').replace(/,/g, '');
  const caption = [
    built.unit === 'in' ? `${+built.w.toFixed(1)} × ${+built.h.toFixed(1)} in` : `${mm(built.w)} × ${mm(built.h)} mm`,
    doc.picture || type === 'free' || type === 'official' ? '' : type === 'custom' ? `x-height ${doc.custom.xh} mm` : doc.country === 'uk' ? `x-height ${real.uk.xh} mm` : built.facts ? `capitals ${+built.facts.capHeight.toFixed(1)} in` : '',
  ].filter(Boolean).join(' · ');

  return (
    <div className="pg full">
      <Nav active="" tabbar={false}>
        <button type="button" className="btn" onClick={() => setExporting(true)}>Export</button>
      </Nav>
      <div className="bar">
        <label className="name"><input type="text" data-own-undo aria-label="Name of this sign" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} /><Icon name="pen" size={16} /></label>
        <div className="group">
          <button type="button" className="btn small" onClick={undo} disabled={!canUndo} title="Undo (Ctrl or Cmd Z)"><Icon name="undo" size={15} /><span>Undo</span></button>
          <button type="button" className="btn small" onClick={redo} disabled={!canRedo} title="Redo (Ctrl or Cmd Shift Z)"><Icon name="redo" size={15} /><span>Redo</span></button>
        </div>
        <div className="snap">
          <button type="button" role="switch" aria-checked={snap} aria-label="Snap to grid" className="swt-b" onClick={() => { setSnap(!snap); writePrefs({ snap: !snap }); }}><i /></button>
          <span onClick={() => { setSnap(!snap); writePrefs({ snap: !snap }); }}>Snap to grid</span>
        </div>
        <span className="sp" />
        <div className="group zoomer">
          <button type="button" className="ib" aria-label="Zoom out" onClick={() => setZoom((z) => Math.max(0.25, +(z / 1.25).toFixed(3)))}><Icon name="minus" size={15} /></button>
          <button type="button" className="zoom" title="Fit to the screen" onClick={() => setZoom(1)}>{Math.round(zoom * 100)}%</button>
          <button type="button" className="ib" aria-label="Zoom in" onClick={() => setZoom((z) => Math.min(8, +(z * 1.25).toFixed(3)))}><Icon name="plus" size={15} /></button>
        </div>
        {own && !wrong ? <span className="chip own">No rules apply</span>
          : wrong ? <button type="button" className="chip bad" onClick={showRules}><Icon name="warn" size={15} />{fails && !departures.length ? `${fails} rule ${fails === 1 ? 'problem' : 'problems'}` : `${wrong} ${wrong === 1 ? 'change' : 'changes'} from ${standard}`}</button>
          : <span className="chip ok"><Icon name="tick" size={15} />{doc.picture ? 'Library drawing' : doc.country === 'us' ? 'Standard layout' : `Follows ${standard}`}</span>}
      </div>
      {trouble && <p className="warnbox trouble" role="alert">{trouble}</p>}
      <div className="ed">
        <Palette doc={doc} built={built} selected={selected} onSelect={pick} add={add} change={change} tab={tab} onTab={setTab} className={panel === 'add' || panel === 'layers' ? 'on' : ''} />
        <Canvas doc={doc} built={built} selected={selected} onSelect={pick} change={change} snap={snap} zoom={zoom} caption={caption} words={words}
          onDrop={(data, x, y) => { try { add(JSON.parse(data) as Spec, { x, y }); } catch { /* not ours */ } }} />
        <Inspector doc={doc} built={built} strict={strict} fonts={letterings} selected={selected} onSelect={pick} change={change} departures={departures} issues={own ? [] : issues}
          onFont={() => setFontBox(true)} className={panel === 'edit' || panel === 'rules' ? 'on' : ''} show={panel === 'rules' ? 'rules' : 'all'} />
      </div>
      <nav className="dock" aria-label="Editor panels">
        {(['edit', 'add', 'layers', 'rules'] as const).map((k) => (
          <button key={k} type="button" className={panel === k ? 'on' : ''} onClick={() => { setPanel(k); if (k === 'add' || k === 'layers') setTab(k); }}>
            <Icon name={k === 'edit' ? 'text' : k === 'add' ? 'plus' : k === 'layers' ? 'eye' : 'tick'} size={17} />
            {k === 'edit' ? 'Edit' : k === 'add' ? 'Add' : k === 'layers' ? 'Layers' : `Rules${wrong ? ` (${wrong})` : ''}`}
          </button>
        ))}
      </nav>
      {exporting && <ExportDialog doc={doc} built={built} issues={issues} name={name} compliant={!own && !wrong} onClose={() => setExporting(false)} />}
      {fontBox && <Alphabets fonts={fonts} onChange={(f) => { setFonts(f); bump(); }} onClose={() => setFontBox(false)} />}
    </div>
  );
}

/** Reads the sign from this browser once the sign alphabets are in. */
export function Editor({ id }: { id: string }) {
  const [state, set] = useState<{ design: Design | null; failed: boolean } | null>(null);
  useEffect(() => {
    let live = true;
    loadSignFonts().then(
      () => { if (live) set({ design: getDesign(id), failed: false }); },
      () => { if (live) set({ design: null, failed: true }); },
    );
    return () => { live = false; };
  }, [id]);
  if (state?.design) return <Sheet design={state.design} />;
  return (
    <div className="pg">
      <Nav active="" tabbar={false} />
      <main className="boot">
        {!state ? <p className="hint">Loading the sign alphabets</p> : (
          <>
            <h1 className="h">{state.failed ? 'The alphabets did not load' : 'That sign is not on this device'}</h1>
            <p>{state.failed ? 'Check your connection, then reload the page.' : 'It may have been made in another browser. Sign in with your PMC ID to bring your signs with you.'}</p>
            <Link className="btn" href="/">Back to Home</Link>
          </>
        )}
      </main>
    </div>
  );
}

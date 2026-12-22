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
import { boardBelow, frameAt, hasFrames, regionOf, targetFrame } from '@/lib/frames';
import { canGrow, growBuilt, stackDown, growToFit, align as alignKeys, arrange, copiesOf, distribute, duplicate, expand, hide, lock, moveMany, pickable, place, removeMany, tie, untie } from '@/lib/actions';
import type { FreeItem } from '@/engine/model';
import { changes } from '@/lib/changes';
import { getDesign, readPrefs, saveDesign, writePrefs, type Design } from '@/lib/designs';
import { editsOf, partPanel, typeOf, usesOwn, type Options } from '@/lib/fields';
import { loadSignFonts } from '@/lib/fonts';
import { useHistory } from '@/lib/history';
import { Icon } from '../Icon';
import { Nav } from '../Nav';
import { Alphabets } from './Alphabets';
import { Canvas, gridOf, type TextField, type View } from './Canvas';
import type { Do } from './Do';
import { Keys, MOD } from './Keys';
import { readPicture } from '@/lib/pictures';
import { Menu, type MenuItem } from './Menu';
import { ExportDialog } from './ExportDialog';
import { addRefusal, guarded, leaveStandard, lockStandard, unlockedUk } from '@/lib/guard';
import { Inspector } from './Inspector';
import { Palette } from './Palette';

type Panel = 'edit' | 'add' | 'layers' | 'rules';

function Sheet({ design }: { design: Design }) {
  const { value: doc, set: raw, undo, redo, canUndo, canRedo } = useHistory<Doc>(design.doc);
  // A blank sign grows to hold whatever is put on it, unless the edit was to the size of the sign itself.
  const change = useCallback((f: (d: Doc) => Doc, tag?: string) => raw((d) => { const n = f(d); if (n.edits?.added !== d.edits?.added && canGrow(n)) return growBuilt(n, (x) => { const st = !usesOwn(x); return build(resolve(x, st), st); }); return n.free.w === d.free.w && n.free.h === d.free.h ? growToFit(n) : n; }, tag), [raw]);
  const [name, setName] = useState(design.name);
  const [sel, setSel] = useState<string[]>([]);
  const [zoom, setZoom] = useState(100);
  const view = useRef<View>(null);
  const clip = useRef<FreeItem[]>([]);
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  const [keysOpen, setKeysOpen] = useState(false);
  const [snap, setSnap] = useState(() => readPrefs().snap);
  const [panel, setPanel] = useState<Panel>('edit');
  const [tab, setTab] = useState<'add' | 'layers'>('add');
  const [fonts, setFonts] = useState<UserFont[]>([]);
  const [loaded, setLoaded] = useState(0);
  const [trouble, setTrouble] = useState('');
  const [guardNote, setGuardNote] = useState('');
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
  const primary = sel[sel.length - 1] ?? '';
  const words = (sel.length === 1 ? partPanel({ built, fonts: letterings }, doc, primary)?.fields ?? [] : []).filter((f): f is TextField => f.t === 'text' && !!f.prop);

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
  useEffect(() => setSel([]), [type, doc.country]);

  const pick = useCallback((keys: string | string[]) => {
    const list = typeof keys === 'string' ? (keys ? [keys] : []) : keys;
    setSel(list);
    if (list.length) setPanel('edit');
  }, []);
  const addRef = useRef<(s: Spec, at?: { x: number; y: number }) => void>(() => undefined);
  const add = (spec: Spec, at?: { x: number; y: number }) => {
    // Putting anything of your own on a TSRGD sign takes it out of the standard; the switch in the top bar puts it back.
    if (guarded(doc)) change(leaveStandard);
    if (spec.kind === 'frame') {
      const r = boardBelow(doc);
      change(() => r.doc); pick(r.id);
      return;
    }
    // On a design made of boards, new things go on the picked board, or the one they are dropped over.
    const board = hasFrames(doc) ? (at ? frameAt(doc, at.x, at.y) : targetFrame(doc, sel)) : undefined;
    const sized = board ? { ...doc, free: { ...doc.free, bg: board.fill, w: board.w, h: board.h } } : doc;
    const made = makeAdded(sized, board ? { ...built, w: board.w, h: board.h } : built, spec, at);
    const placed = at ? made : clearSpot(doc, built, made, board ? regionOf(board, doc.free.unit) : undefined);
    const item = board ? { ...placed, parent: board.id } : placed;
    change((d) => addItem(d, item));
    pick(item.id);
    if (spec.kind === 'text') setTypeNew(true);
  };
  addRef.current = add;
  // New text is ready to type over at once.
  useEffect(() => {
    if (!typeNew) return;
    const box = document.querySelector<HTMLTextAreaElement>('.side.r textarea[data-prop="text"]');
    box?.focus(); box?.select();
    setTypeNew(false);
  }, [typeNew, sel]);


  // ------------------------------------------------------------ what can be done to the pick
  const step = gridOf(built).minor;
  const ref = useRef({ doc, built, sel, snap });
  ref.current = { doc, built, sel, snap };
  const act: Do = useMemo(() => {
    const now = () => ref.current;
    const keys = () => now().sel;
    const onPick = (fn: (d: Doc, k: string[]) => Doc, tag = '') => { if (keys().length) change((d) => fn(d, keys()), tag); };
    return {
      duplicate: () => { const r = duplicate(now().doc, now().built, keys()); if (r.keys.length) { change(() => r.doc); pick(r.keys); } },
      copy: () => { clip.current = copiesOf(now().doc, now().built, keys()); },
      paste: () => {
        if (!clip.current.length) return;
        const by = step * 2;
        const stamp = Date.now().toString(36);
        const items = clip.current.map((v) => ({ ...structuredClone(v), id: `${v.id}p${stamp}`, x: v.x + by, y: v.y + by }))
          // Things pasted with their board go on the pasted board.
          .map((v, _i, all) => (v.parent && all.some((a) => a.id === `${v.parent}p${stamp}`) ? { ...v, parent: `${v.parent}p${stamp}` } : v));
        clip.current = items.map((v) => ({ ...v }));
        const r = place(now().doc, items);
        change(() => r.doc); pick(r.keys);
      },
      remove: () => { if (keys().length) { change((d) => removeMany(d, keys())); pick([]); } },
      align: (how, to) => onPick((d, k) => alignKeys(d, now().built, k, how, to)),
      distribute: (axis) => onPick((d, k) => distribute(d, now().built, k, axis)),
      stack: (gap) => { onPick((d, k) => stackDown(d, now().built, k, gap)); },
      arrange: (how) => onPick((d, k) => arrange(d, now().built, k, how)),
      lock: (on) => { onPick((d, k) => lock(d, k, on)); if (on) pick([]); },
      hide: (on) => { onPick((d, k) => hide(d, k, on)); if (on) pick([]); },
      tie: () => onPick((d, k) => tie(d, k)),
      untie: () => onPick((d, k) => untie(d, k)),
      selectAll: () => pick(pickable(now().doc, now().built)),
      fit: () => view.current?.fit(),
      toSelection: () => view.current?.toSelection(),
      edit: () => { view.current?.edit(); },
      shortcuts: () => setKeysOpen(true),
    };
  }, [change, pick, step]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      // Keys pressed in a box over the page belong to that box, never to the sign behind it.
      if (t.closest('input, textarea, select, [role="combobox"], [contenteditable="true"]') || document.querySelector('dialog[open]')) {
        // Escape steps out of a box, back to the sign.
        if (e.key === 'Escape' && t.closest('input, textarea') && !document.querySelector('dialog[open]')) t.blur();
        return;
      }
      const mod = e.metaKey || e.ctrlKey, k = e.key.toLowerCase(), have = sel.length > 0;
      const go = (fn: () => void) => { e.preventDefault(); fn(); };
      if (mod) {
        if (k === 'a') go(act.selectAll);
        else if (k === 'd' && have) go(act.duplicate);
        else if (k === 'c' && have) go(act.copy);
        else if (k === 'v') go(act.paste);
        else if (k === 'g' && have) go(e.shiftKey ? act.untie : act.tie);
        else if (k === 'l' && e.shiftKey && have) go(() => act.lock(!sel.every((x) => editsOf(doc).locked?.includes(x))));
        else if (k === 'h' && e.shiftKey && have) go(() => act.hide(true));
        else if (e.key === ']' && have) go(() => act.arrange('front'));
        else if (e.key === '[' && have) go(() => act.arrange('back'));
        else if (k === '=' || k === '+') go(() => view.current?.zoomBy(1.25));
        else if (k === '-') go(() => view.current?.zoomBy(1 / 1.25));
        else if (k === '0') go(act.fit);
        return;
      }
      if (e.altKey) return;
      const by: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
      if (by[e.key] && have && !t.closest('a, [role="tab"], [role="slider"], [role="switch"], [role="radio"], [role="menuitem"], [role="option"]')) { const m = e.shiftKey ? 8 : 1; go(() => change((d) => moveMany(d, sel, by[e.key][0] * m, by[e.key][1] * m), `nudge:${sel.join(',')}`)); }
      else if ((e.key === 'Delete' || e.key === 'Backspace') && have) go(act.remove);
      else if (e.key === 'Escape') { if (have) go(() => pick([])); }
      else if (e.key === 'Enter' && have && !t.closest('button, a')) go(act.edit);
      else if (e.key === ']' && have) go(() => act.arrange('forward'));
      else if (e.key === '[' && have) go(() => act.arrange('backward'));
      else if (e.key === '!' || (e.shiftKey && e.code === 'Digit1')) go(act.fit);
      else if (e.key === '@' || (e.shiftKey && e.code === 'Digit2')) go(act.toSelection);
      else if (e.key === '+' || e.key === '=') go(() => view.current?.zoomBy(1.25));
      else if (e.key === '-') go(() => view.current?.zoomBy(1 / 1.25));
      else if (e.key === '?' || (e.key === '/' && e.shiftKey)) go(act.shortcuts);
      else if (!e.shiftKey && !t.closest('button, a')) {
        if (k === 't') go(() => add({ kind: 'text' }));
        else if (k === 'r') go(() => add({ kind: 'shape', shape: 'rect' }));
        else if (k === 'o') go(() => add({ kind: 'shape', shape: 'ellipse' }));
        else if (k === 'l') go(() => add({ kind: 'shape', shape: 'rect', line: true }));
      }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });

  const locked = sel.length > 0 && sel.every((x) => editsOf(doc).locked?.includes(x));
  const menuItems = (): MenuItem[] => {
    const have = sel.length > 0, many = sel.length > 1;
    if (!have) return [
      { label: 'Select all', hint: `${MOD} A`, run: act.selectAll }, { label: 'Paste', hint: `${MOD} V`, run: act.paste, off: !clip.current.length },
      '-', { label: 'Fit the sign', hint: 'Shift 1', run: act.fit }, { label: 'Keys and mouse', hint: '?', run: act.shortcuts },
    ];
    return [
      { label: 'Copy in place', hint: `${MOD} D`, run: act.duplicate }, { label: 'Copy', hint: `${MOD} C`, run: act.copy }, { label: 'Paste', hint: `${MOD} V`, run: act.paste, off: !clip.current.length },
      '-', { label: 'Bring to front', hint: `${MOD} ]`, run: () => act.arrange('front') }, { label: 'Bring forward', hint: ']', run: () => act.arrange('forward') },
      { label: 'Send back', hint: '[', run: () => act.arrange('backward') }, { label: 'Send to back', hint: `${MOD} [`, run: () => act.arrange('back') },
      '-', ...(many ? [{ label: 'Tie together', hint: `${MOD} G`, run: act.tie }, { label: 'Untie', hint: `${MOD} Shift G`, run: act.untie }] : []),
      { label: locked ? 'Unlock' : 'Lock', hint: `${MOD} Shift L`, run: () => act.lock(!locked) }, { label: 'Hide', hint: `${MOD} Shift H`, run: () => act.hide(true) },
      { label: 'Zoom to this', hint: 'Shift 2', run: act.toSelection },
      '-', { label: 'Delete', hint: 'Del', run: act.remove, danger: true },
    ];
  };

  // Pictures brought in by the picker, by dropping them on the sign, or by pasting.
  const [heads, setHeads] = useState('');
  const bring = useCallback(async (files: File[], at?: { x: number; y: number }) => {
    const notes: string[] = [];
    for (const [i, file] of files.entries()) {
      try {
        const pic = await readPicture(file);
        if (pic.note) notes.push(pic.note);
        addRef.current({ kind: 'image', src: pic.src, ratio: pic.ratio }, at ? { x: at.x + i * step, y: at.y + i * step } : undefined);
      } catch (e) { notes.push(e instanceof Error ? e.message : 'That picture could not be added.'); }
    }
    setHeads(notes.join(' '));
  }, [step]);
  useEffect(() => {
    const paste = (e: ClipboardEvent) => {
      if ((e.target as HTMLElement).closest('input, textarea')) return;
      const files = [...(e.clipboardData?.files ?? [])].filter((f) => f.type.startsWith('image/'));
      if (files.length) { e.preventDefault(); void bring(files); }
    };
    window.addEventListener('paste', paste);
    return () => window.removeEventListener('paste', paste);
  }, [bring]);

  const left = unlockedUk(doc);
  const own = left || (!doc.picture && (type === 'custom' || type === 'free'));
  const standard = doc.picture ? 'the drawing' : doc.country === 'uk' ? 'TSRGD' : 'MUTCD';
  const fails = own ? 0 : issues.filter((i) => i.level === 'fail').length;
  const wrong = departures.length + fails;
  const showRules = () => {
    setSel([]);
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
          <button type="button" role="switch" aria-checked={snap} aria-label="Snap to the grid, other parts and the standard place" className="swt-b" onClick={() => { setSnap(!snap); writePrefs({ snap: !snap }); }}><i /></button>
          <span onClick={() => { setSnap(!snap); writePrefs({ snap: !snap }); }} title="Snap to the grid, to the other parts and back to the place the standard puts them. Hold Alt to drag freely.">Snap</span>
        </div>
        <span className="sp" />
        <div className="group zoomer">
          <button type="button" className="ib" aria-label="Zoom out" onClick={() => view.current?.zoomBy(1 / 1.25)}><Icon name="minus" size={15} /></button>
          <button type="button" className="zoom" title="Fit the whole sign (Shift 1)" onClick={act.fit}>{zoom}%</button>
          <button type="button" className="ib" aria-label="Zoom in" onClick={() => view.current?.zoomBy(1.25)}><Icon name="plus" size={15} /></button>
          <button type="button" className="ib" aria-label="Keys and mouse" title="Keys and mouse (?)" onClick={act.shortcuts}><Icon name="keys" size={16} /></button>
        </div>
        {(guarded(doc) || left) && (
          <label className="snap tsrgd-sw" title="On: the sign is held to TSRGD. Off: do what you like, nothing is checked.">
            <button type="button" role="switch" aria-checked={!left} aria-label="Hold this sign to TSRGD" className="swt-b" onClick={() => change(left ? lockStandard : leaveStandard)}><i /></button>
            <span onClick={() => change(left ? lockStandard : leaveStandard)}>TSRGD</span>
          </label>
        )}
        {own && (!wrong || left) ? <span className="chip own">{left ? 'Not a TSRGD sign' : 'No rules apply'}</span>
          : wrong ? <button type="button" className="chip bad" onClick={showRules}><Icon name="warn" size={15} />{fails && !departures.length ? `${fails} rule ${fails === 1 ? 'problem' : 'problems'}` : `${wrong} ${wrong === 1 ? 'change' : 'changes'} from ${standard}`}</button>
          : <span className="chip ok"><Icon name="tick" size={15} />{doc.picture ? 'Library drawing' : doc.country === 'us' ? 'Standard layout' : `Follows ${standard}`}</span>}
      </div>
      {trouble && <p className="warnbox trouble" role="alert">{trouble}</p>}
      {guardNote && <p className="warnbox trouble" role="alert">{guardNote} <button type="button" className="lnk" onClick={() => { change(leaveStandard); setGuardNote(''); }}>Leave TSRGD for this sign</button> <button type="button" className="lnk" onClick={() => setGuardNote('')}>Keep it to TSRGD</button></p>}
      {heads && <p className="warnbox trouble" role="status">{heads} <button type="button" className="lnk" onClick={() => setHeads('')}>Close</button></p>}
      <div className="ed">
        <Palette doc={doc} built={built} selected={sel} onSelect={pick} add={add} change={change} onFiles={(f) => void bring(f)} tab={tab} onTab={setTab} className={panel === 'add' || panel === 'layers' ? 'on' : ''} />
        <Canvas doc={doc} built={built} selected={sel} onSelect={pick} change={raw} snap={snap} caption={caption} words={words} view={view} onZoomed={setZoom} onMenu={(x, y) => setMenu({ x, y })}
          onFiles={(f, x, y) => void bring(f, { x, y })} onDrop={(data, x, y) => { try { add(JSON.parse(data) as Spec, { x, y }); } catch { /* not ours */ } }} />
        <Inspector doc={doc} built={built} strict={strict} fonts={letterings} selected={sel} act={act} onSelect={pick} change={change} departures={departures} issues={own ? [] : issues}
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
      {menu && <Menu at={menu} items={menuItems()} onClose={() => setMenu(null)} />}
      {keysOpen && <Keys onClose={() => setKeysOpen(false)} />}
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

'use client';
import { useEffect, useMemo, useState, type DragEvent, type ReactNode } from 'react';
import { ARROW_STYLES, arrowGlyph } from '@/engine/glyphs';
import { findSigns } from '@/engine/official';
import { LIBRARY, loadPicture, pictureSvg } from '@/engine/picture';
import { nodeToSvg } from '@/engine/scene';
import { symbolNode, symbolSize, type SymbolId } from '@/engine/symbols';
import type { Built } from '@/engine/layout';
import type { Doc, FreeShape } from '@/engine/model';
import type { Spec } from '@/lib/add';
import { editsOf, findItem, isFreeDoc, partName, removePart } from '@/lib/fields';
import { Icon } from '../Icon';
import { DRAG_TYPE } from './Canvas';
import type { Change } from './Fields';

const SYMBOLS: [SymbolId, string][] = [['lorry', 'Lorry'], ['walker', 'Walker'], ['cycle', 'Cycle'], ['parking', 'Parking']];
const SHAPES: [string, FreeShape, boolean, string][] = [
  ['Rectangle', 'rect', false, 'M3 6h18v12H3z'], ['Circle', 'ellipse', false, 'M12 3a9 9 0 100 18 9 9 0 000-18z'], ['Triangle', 'triangle', false, 'M12 4l9 16H3z'], ['Line', 'rect', true, 'M3 12h18'],
  ['Diamond', 'diamond', false, 'M12 3l9 9-9 9-9-9z'], ['Octagon', 'octagon', false, 'M8 3h8l5 5v8l-5 5H8l-5-5V8z'], ['Block arrow', 'arrow', false, 'M3 9h11V4l7 8-7 8v-5H3z'],
];
const QUICK = {
  uk: {
    symbols: ['uk-dft-direction-and-tourist-signs-21', 'uk-dft-direction-and-tourist-signs-8', 'uk-dft-direction-and-tourist-signs-15', 'uk-dft-direction-and-tourist-signs-19'],
    signs: ['uk-dft-regulatory-signs-4', 'uk-dft-speed-limit-signs-2', 'uk-dft-warning-signs-100', 'uk-dft-speed-limit-signs-17'],
  },
  us: {
    symbols: ['us-guide-255', 'us-informational-1', 'us-recreational-15', 'us-recreational-39'],
    signs: ['us-regulatory-0', 'us-regulatory-32', 'us-warning-188', 'us-warning-277'],
  },
};
/** Tourist symbols in the UK; the green-and-brown recreation symbols in the US. */
const isSymbol = (e: (typeof LIBRARY)[number]) => (e[1] === 'us' ? e[2] === 'recreational' : /^T\d/.test(e[3]));
const short = (name: string) => name.replace(/\s+/g, ' ').replace(/^Tourist symbol for [^:]+:\s*/, '').replace(/^[A-Z]+\d+-\d+\w*\s+/, '');

/** A library drawing as a small picture, fetched when its tile first shows. */
export function Thumb({ id }: { id: string }) {
  const [src, setSrc] = useState('');
  useEffect(() => {
    let live = true;
    const show = () => { const s = pictureSvg(id); if (live && s) setSrc(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(s)}`); };
    loadPicture(id).then(show, () => undefined);
    return () => { live = false; };
  }, [id]);
  return src ? <img src={src} alt="" draggable={false} loading="lazy" /> : null;
}

function Tile({ spec, name, add, children }: { spec: Spec; name: string; add: (s: Spec) => void; children: ReactNode }) {
  const start = (e: DragEvent) => { e.dataTransfer.setData(DRAG_TYPE, JSON.stringify(spec)); e.dataTransfer.effectAllowed = 'copy'; };
  return <button type="button" className="tile" title={name} aria-label={`Add ${name}`} draggable onDragStart={start} onClick={() => add(spec)}>{children}</button>;
}

function Arrow({ style }: { style: string }) {
  const g = arrowGlyph(style, 100);
  const m = Math.max(g.w, g.h) * 1.16;
  return <svg viewBox={`${-m / 2} ${-m / 2} ${m} ${m}`} aria-hidden="true"><path d={g.d} transform={g.tf} fill="#171717" /></svg>;
}
function Symbol_({ id }: { id: SymbolId }) {
  const size = symbolSize(id);
  const m = Math.max(size.w, size.h) * 1.12;
  const markup = useMemo(() => nodeToSvg(symbolNode(id, (m - size.w) / 2, (m - size.h) / 2, '#171717')), [id, m, size.w, size.h]);
  return <svg viewBox={`0 0 ${m} ${m}`} aria-hidden="true" dangerouslySetInnerHTML={{ __html: markup }} />;
}

interface Props { doc: Doc; built: Built; selected: string; onSelect: (key: string) => void; add: (s: Spec) => void; change: Change }

function Add({ doc, add }: Pick<Props, 'doc' | 'add'>) {
  const [query, setQuery] = useState('');
  const [all, setAll] = useState(false);
  const country = doc.country;
  const mine = useMemo(() => LIBRARY.filter((e) => e[1] === country).map((e) => ({ id: e[0], code: e[3], name: e[4].replace(/\n/g, ' '), entry: e })), [country]);
  const q = query.trim().toLowerCase();
  const signTile = (id: string) => { const s = mine.find((v) => v.id === id); return s ? <Tile key={id} spec={{ kind: 'sign', sign: id }} name={`${s.code} ${short(s.name)}`} add={add}><Thumb id={id} /></Tile> : null; };
  const arrows = ARROW_STYLES.filter(([, label]) => !q || `${label} arrow`.toLowerCase().includes(q));
  const symbols = country === 'uk' ? SYMBOLS.filter(([, label]) => !q || `${label} symbol`.toLowerCase().includes(q)) : [];
  const shapes = SHAPES.filter(([label]) => !q || `${label} shape`.toLowerCase().includes(q));
  const found = q ? findSigns(mine, q) : [];
  const symbolSigns = all ? mine.filter((s) => isSymbol(s.entry)).map((s) => s.id) : QUICK[country].symbols;

  return (
    <>
      <button type="button" className="btn" draggable onDragStart={(e) => e.dataTransfer.setData(DRAG_TYPE, JSON.stringify({ kind: 'text' }))} onClick={() => add({ kind: 'text' })}><Icon name="text" /> Add text</button>
      <label className="search">
        <Icon name="search" size={16} />
        <input type="search" placeholder="Search arrows, symbols, signs" aria-label="Search arrows, symbols and signs" value={query} onChange={(e) => setQuery(e.target.value)} />
      </label>
      {arrows.length > 0 && <><h3 className="cap">Arrows</h3><div className="tiles">{arrows.map(([v, label]) => <Tile key={v} spec={{ kind: 'arrow', glyph: v }} name={`${label} arrow`} add={add}><Arrow style={v} /></Tile>)}</div></>}
      {!q && (
        <>
          <h3 className="cap row">Symbols <button type="button" className="lnk" onClick={() => setAll(!all)}>{all ? 'Fewer' : 'See all'}</button></h3>
          <div className="tiles">
            {symbols.map(([v, label]) => <Tile key={v} spec={{ kind: 'symbol', glyph: v }} name={label} add={add}><Symbol_ id={v} /></Tile>)}
            {symbolSigns.map(signTile)}
          </div>
          <h3 className="cap">Signs</h3>
          <div className="tiles">{QUICK[country].signs.map(signTile)}</div>
        </>
      )}
      {q && symbols.length > 0 && <><h3 className="cap">Symbols</h3><div className="tiles">{symbols.map(([v, label]) => <Tile key={v} spec={{ kind: 'symbol', glyph: v }} name={label} add={add}><Symbol_ id={v} /></Tile>)}</div></>}
      {q && found.length > 0 && <><h3 className="cap">Signs ({found.length})</h3><div className="tiles">{found.slice(0, 48).map((s) => signTile(s.id))}</div>{found.length > 48 && <p className="hint">Keep typing to narrow these down.</p>}</>}
      {shapes.length > 0 && (
        <>
          <h3 className="cap">Shapes</h3>
          <div className="tiles">
            {shapes.map(([label, shape, line, d]) => (
              <Tile key={label} spec={{ kind: 'shape', shape, line }} name={label} add={add}>
                <svg viewBox="0 0 24 24" fill="none" stroke="#171717" strokeWidth="2.6" aria-hidden="true"><path d={d} /></svg>
              </Tile>
            ))}
          </div>
        </>
      )}
      {q && !arrows.length && !symbols.length && !shapes.length && !found.length && <p className="hint">Nothing is called that. Try a diagram number such as 616.</p>}
    </>
  );
}

/** Every piece of the sign, top one first, with the ones taken off at the end. */
function Layers({ doc, built, selected, onSelect, change }: Omit<Props, 'add'>) {
  const edits = editsOf(doc);
  const rows = [...built.parts].reverse().map((p) => p.key);
  const gone = edits.hidden.filter((k) => !rows.includes(k));
  const row = (key: string, off: boolean) => {
    const { kind, name } = partName(doc, key);
    const mine = !!findItem(doc, key);
    return (
      <li key={key} className={`${selected === key ? 'on' : ''}${off ? ' off' : ''}`}>
        <button type="button" className="l-name" onClick={() => !off && onSelect(key)}><b>{name || kind}</b>{name && <small>{kind}</small>}</button>
        <button type="button" className="l-eye" aria-label={`${mine ? 'Delete' : off ? 'Show' : 'Hide'} ${name || kind}`} title={mine ? 'Delete' : off ? 'Show' : 'Hide'}
          onClick={() => {
            if (mine) { change((d) => removePart(d, key)); onSelect(''); return; }
            change((d) => { const e = editsOf(d); return { ...d, edits: { ...e, hidden: off ? e.hidden.filter((k) => k !== key) : [...e.hidden, key] } }; });
            if (!off && selected === key) onSelect('');
          }}>
          <Icon name={mine ? 'bin' : off ? 'off' : 'eye'} size={16} />
        </button>
      </li>
    );
  };
  if (!rows.length && !gone.length) return <p className="hint">{isFreeDoc(doc) ? 'Nothing on the sign yet. Add text, a shape or a sign.' : 'This sign is drawn in one piece.'}</p>;
  return <ul className="layers">{rows.map((k) => row(k, false))}{gone.map((k) => row(k, true))}</ul>;
}

export function Palette(props: Props & { className: string; tab: 'add' | 'layers'; onTab: (t: 'add' | 'layers') => void }) {
  const { className, tab, onTab } = props;
  return (
    <aside className={`side l ${className}`} aria-label="Add and layers">
      <div className="seg tight" role="group" aria-label="Panel">
        <button type="button" aria-pressed={tab === 'add'} onClick={() => onTab('add')}>Add</button>
        <button type="button" aria-pressed={tab === 'layers'} onClick={() => onTab('layers')}>Layers</button>
      </div>
      {tab === 'add' ? <Add doc={props.doc} add={props.add} /> : <Layers {...props} />}
    </aside>
  );
}

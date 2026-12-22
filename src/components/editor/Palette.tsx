'use client';
import { guarded, leaveStandard } from '@/lib/guard';
import { useEffect, useMemo, useState, type DragEvent, type ReactNode } from 'react';
import { arrowGlyph, arrowsFor } from '@/engine/glyphs';
import { findSigns } from '@/engine/official';
import { LIBRARY, loadPicture, pictureSvg } from '@/engine/picture';
import { nodeToSvg } from '@/engine/scene';
import { SYMBOL_LIST, symbolNode, symbolSize, type SymbolId } from '@/engine/symbols';
import { inSection, SECTIONS } from '@/lib/catalog';
import type { Built } from '@/engine/layout';
import type { Doc, FreeShape } from '@/engine/model';
import type { Spec } from '@/lib/add';
import { Icon } from '../Icon';
import { DRAG_TYPE } from './Canvas';
import type { Change } from './Fields';
import { Layers } from './Layers';
import { isFreeDoc } from '@/lib/fields';

const SYMBOLS: [SymbolId, string][] = SYMBOL_LIST.map((v) => [v.id, v.label]);
const QUICK_SYMBOLS: SymbolId[] = ['lorry', 'walker', 'cycle', 'parking', 'wc', 'fuel', 'hospital'];
const SHAPES: [string, FreeShape, boolean, string][] = [
  ['Rectangle', 'rect', false, 'M3 6h18v12H3z'], ['Circle', 'ellipse', false, 'M12 3a9 9 0 100 18 9 9 0 000-18z'], ['Triangle', 'triangle', false, 'M12 4l9 16H3z'], ['Line', 'rect', true, 'M3 12h18'],
  ['Diamond', 'diamond', false, 'M12 3l9 9-9 9-9-9z'], ['Octagon', 'octagon', false, 'M8 3h8l5 5v8l-5 5H8l-5-5V8z'], ['Block arrow', 'arrow', false, 'M3 9h11V4l7 8-7 8v-5H3z'],
];
const QUICK = {
  uk: {
    symbols: ['uk-dft-direction-and-tourist-signs-68'],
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

interface Props { doc: Doc; built: Built; selected: string[]; onSelect: (keys: string[]) => void; add: (s: Spec) => void; change: Change; onFiles: (f: File[]) => void }

function Add({ doc, add, onFiles, change }: Pick<Props, 'doc' | 'add' | 'change'> & { onFiles: (f: File[]) => void }) {
  const [query, setQuery] = useState('');
  const [all, setAll] = useState(false);
  const country = doc.country;
  const mine = useMemo(() => LIBRARY.filter((e) => e[1] === country).map((e) => ({ id: e[0], code: e[3], name: e[4].replace(/\n/g, ' '), entry: e })), [country]);
  const q = query.trim().toLowerCase();
  const signTile = (id: string) => { const s = mine.find((v) => v.id === id); return s ? <Tile key={id} spec={{ kind: 'sign', sign: id }} name={`${s.code} ${short(s.name)}`} add={add}><Thumb id={id} /></Tile> : null; };
  const arrows = arrowsFor(country).filter(([, label]) => !q || `${label} arrow`.toLowerCase().includes(q));
  const symbols = country === 'uk' ? SYMBOLS.filter(([id, label]) => (q ? `${label} symbol`.toLowerCase().includes(q) : !all && QUICK_SYMBOLS.includes(id))) : [];
  const glyphTile = ([v, label]: [SymbolId, string]) => <Tile key={v} spec={{ kind: 'symbol', glyph: v }} name={label} add={add}><Symbol_ id={v} /></Tile>;
  const shapes = SHAPES.filter(([label]) => !q || `${label} shape`.toLowerCase().includes(q));
  const found = q ? findSigns(mine, q) : [];
  const symbolSigns = all ? [] : QUICK[country].symbols;
  // Everything that can be dropped on a sign as a symbol, in groups.
  const groups = useMemo(() => {
    const out: { name: string; glyphs: [SymbolId, string][]; signs: string[] }[] = [];
    if (country === 'uk') {
      for (const g of ['Facilities', 'Camping and picnic', 'Travel']) out.push({ name: g, glyphs: SYMBOL_LIST.filter((v) => v.group === g).map((v) => [v.id, v.label]), signs: [] });
      for (const [id, name] of [['diversion', 'Diversion routes'], ['emergency', 'Emergency routes and phones'], ['tourist', 'Tourist symbols']] as const) {
        const sec = SECTIONS.uk.find((x) => x.id === id);
        if (sec) out.push({ name, glyphs: [], signs: mine.filter((m) => inSection(sec, m.entry)).map((m) => m.id) });
      }
    } else out.push({ name: 'Recreation', glyphs: [], signs: mine.filter((m) => isSymbol(m.entry)).map((m) => m.id) });
    return out;
  }, [country, mine]);

  if (guarded(doc)) {
    return (
      <>
        <p className="hint lockhint">This sign follows TSRGD. Its wording, symbols and layout are set by the Regulations, so nothing can be added to it. Click a part of the sign to change what TSRGD permits.</p>
        <button type="button" className="btn" onClick={() => change(leaveStandard)}>Leave TSRGD for this sign</button>
        <p className="hint">The sign is then marked as not a TSRGD sign, and nothing on it is checked.</p>
      </>
    );
  }
  return (
    <>
      <button type="button" className="btn" draggable onDragStart={(e) => e.dataTransfer.setData(DRAG_TYPE, JSON.stringify({ kind: 'text' }))} onClick={() => add({ kind: 'text' })}><Icon name="text" /> Add text</button>
      {isFreeDoc(doc) && <button type="button" className="btn" onClick={() => add({ kind: 'frame' })} title="A new sign hung below the lowest one, on the same backing board"><Icon name="plus" size={16} /> Add a sign below</button>}
      <label className="btn upload">
        <Icon name="image" size={16} /> Add a picture
        <input type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml" multiple hidden aria-label="Add a picture from your computer" onChange={(e) => { const f = [...(e.target.files ?? [])]; e.target.value = ''; if (f.length) onFiles(f); }} />
      </label>
      <label className="search">
        <Icon name="search" size={16} />
        <input type="search" placeholder="Search arrows, symbols, signs" aria-label="Search arrows, symbols and signs" value={query} onChange={(e) => setQuery(e.target.value)} />
      </label>
      {arrows.length > 0 && <><h3 className="cap">Arrows</h3><div className="tiles">{arrows.map(([v, label]) => <Tile key={v} spec={{ kind: 'arrow', glyph: v }} name={`${label} arrow`} add={add}><Arrow style={v} /></Tile>)}</div></>}
      {!q && (
        <>
          <h3 className="cap row">Symbols <button type="button" className="lnk" onClick={() => setAll(!all)}>{all ? 'Fewer' : 'See all'}</button></h3>
          <div className="tiles">
            {symbols.map(glyphTile)}
            {symbolSigns.map(signTile)}
          </div>
          {all && groups.map((g) => (
            <div key={g.name} className="symgroup">
              <h4 className="cap sub">{g.name}</h4>
              <div className="tiles">{g.glyphs.map(glyphTile)}{g.signs.map(signTile)}</div>
            </div>
          ))}
          <h3 className="cap">Signs</h3>
          <div className="tiles">{QUICK[country].signs.map(signTile)}</div>
        </>
      )}
      {q && symbols.length > 0 && <><h3 className="cap">Symbols</h3><div className="tiles">{symbols.map(glyphTile)}</div></>}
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

export function Palette(props: Props & { className: string; tab: 'add' | 'layers'; onTab: (t: 'add' | 'layers') => void }) {
  const { className, tab, onTab } = props;
  return (
    <aside className={`side l ${className}`} aria-label="Add and layers">
      <div className="seg tight" role="group" aria-label="Panel">
        <button type="button" aria-pressed={tab === 'add'} onClick={() => onTab('add')}>Add</button>
        <button type="button" aria-pressed={tab === 'layers'} onClick={() => onTab('layers')}>Layers</button>
      </div>
      {tab === 'add' ? <Add doc={props.doc} add={props.add} change={props.change} onFiles={props.onFiles} /> : <Layers {...props} />}
    </aside>
  );
}

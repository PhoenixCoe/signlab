/** The left panel for a free design: add things, change the one that is picked, and set the sign itself. */
import { useState } from 'react';
import { makeItem, signWidth } from '../engine/free';
import { isAlphabet } from '../engine/own';
import type { FreeDoc, FreeItem, FreeShape } from '../engine/model';
import { findSigns, officialById, OFFICIAL, type Official } from '../engine/official';
import { useArtwork } from './art';
import { svgUrl } from './Board';
import { Area, Num, SegRow, Select } from './controls';
import { Swatches } from './Swatches';

const SHAPES: [FreeShape, string][] = [['rect', 'Box'], ['ellipse', 'Circle'], ['triangle', 'Triangle'], ['diamond', 'Diamond'], ['octagon', 'Octagon'], ['arrow', 'Arrow']];
const entry = (s: Official): [string, string, string] => [s.id, 'uk', s.category];

export const itemName = (item?: FreeItem) => {
  if (!item) return '';
  if (item.kind === 'text') return item.text.split('\n')[0].slice(0, 28) || 'Empty text';
  if (item.kind === 'shape') return SHAPES.find(([v]) => v === item.shape)![1];
  return `Sign ${officialById(item.sign)?.code ?? ''}`;
};

export interface FreeActions {
  patch: (id: string, c: Partial<FreeItem>) => void;
  add: (item: FreeItem) => void;
  remove: (id: string) => void;
  duplicate: (id: string) => void;
  /** Move an item up (1) or down (-1) the pile. */
  restack: (id: string, by: 1 | -1) => void;
}

export function FreeEditor({ doc, set, selected, onSelect, actions, fontOptions }: {
  doc: FreeDoc; set: (c: Partial<FreeDoc>) => void; selected: string; onSelect: (id: string) => void; actions: FreeActions; fontOptions: readonly (readonly [string, string])[];
}) {
  const item = doc.items.find((i) => i.id === selected);
  const [query, setQuery] = useState('');
  const found = findSigns(OFFICIAL, query).slice(0, 30);
  const { svgOf } = useArtwork(found.map(entry));
  const inch = doc.unit === 'in';
  const step = inch ? 0.25 : 10;
  const unit = doc.unit;
  const change = (c: Partial<FreeItem>) => item && actions.patch(item.id, c);

  function units(next: 'mm' | 'in') {
    if (next === unit) return;
    const k = next === 'in' ? 1 / 25.4 : 25.4;
    const v = (n: number) => +(n * k).toFixed(next === 'in' ? 2 : 0);
    set({ unit: next, w: v(doc.w), h: v(doc.h), borderW: v(doc.borderW), radius: v(doc.radius),
      items: doc.items.map((i) => ({ ...i, x: v(i.x), y: v(i.y), w: v(i.w), h: v(i.h), strokeW: v(i.strokeW), radius: v(i.radius) })) });
  }

  return (
    <>
      <h3>Add</h3>
      <div className="pad">
        <div className="adds">
          <button type="button" onClick={() => actions.add(makeItem(doc, { kind: 'text', text: 'Text', font: inch ? 'fhwa-em' : 'transport-medium' }))}>Text</button>
          {SHAPES.map(([shape, label]) => <button type="button" key={shape} onClick={() => actions.add(makeItem(doc, { kind: 'shape', shape }))}>{label}</button>)}
        </div>
        <input className="field" type="search" aria-label="Add an official sign or symbol" placeholder="Add an official sign: search" value={query} onChange={(e) => setQuery(e.target.value)} />
        {query.trim() !== '' && (
          <ul className="picks">
            {found.map((s) => {
              const svg = svgOf(entry(s));
              return (
                <li key={s.id}>
                  <button type="button" onClick={() => { actions.add(makeItem(doc, { kind: 'sign', sign: s.id, w: +(signWidth(s.id) / (inch ? 25.4 : 1)).toFixed(inch ? 1 : 0) })); setQuery(''); }}>
                    {svg ? <img src={svgUrl(svg)} alt="" /> : <span />}<span><b>{s.code}</b> {s.name}</span>
                  </button>
                </li>
              );
            })}
            {!found.length && <li className="note">No official sign matches.</li>}
          </ul>
        )}
      </div>

      {item ? (
        <>
          <h3>{item.kind === 'text' ? 'This text' : item.kind === 'shape' ? `This ${itemName(item).toLowerCase()}` : itemName(item)}</h3>
          <div className="pad">
            {item.kind === 'text' && (
              <>
                <Area label="Words" value={item.text} onChange={(text) => change({ text })} />
                <Select label="Lettering" value={item.font} options={fontOptions} onChange={(font) => change({ font })} />
                <Num label={`Capitals ${unit}`} value={item.h} min={0} max={100000} step={step} onChange={(h) => change({ h: Math.max(0.1, h) })} />
                <SegRow label="Align" value={item.align} onChange={(align) => change({ align })} options={[['left', 'Left'], ['centre', 'Centre'], ['right', 'Right']]} />
                <Swatches label="Colour" value={item.fill} onChange={(fill) => change({ fill })} />
                {!isAlphabet(item.font) && <p className="note">Any script can be typed in this font.</p>}
              </>
            )}
            {item.kind === 'shape' && (
              <>
                <Num label={`Width ${unit}`} value={item.w} min={0} max={100000} step={step} onChange={(w) => change({ w: Math.max(0.1, w) })} />
                <Num label={`Height ${unit}`} value={item.h} min={0} max={100000} step={step} onChange={(h) => change({ h: Math.max(0.1, h) })} />
                <Swatches label="Fill" value={item.fill} onChange={(fill) => change({ fill })} none />
                {item.shape !== 'arrow' && (
                  <>
                    <Swatches label="Border" value={item.stroke} onChange={(stroke) => change({ stroke, strokeW: stroke ? item.strokeW || (inch ? 0.75 : 20) : 0 })} none />
                    {item.stroke && <Num label={`Border ${unit}`} value={item.strokeW} min={0} max={10000} step={inch ? 0.25 : 5} onChange={(strokeW) => change({ strokeW: Math.max(0, strokeW) })} />}
                  </>
                )}
                {item.shape !== 'ellipse' && <Num label={`Corners ${unit}`} value={item.radius} min={0} max={10000} step={inch ? 0.25 : 5} onChange={(radius) => change({ radius: Math.max(0, radius) })} />}
              </>
            )}
            {item.kind === 'sign' && <Num label={`Width ${unit}`} value={item.w} min={0} max={100000} step={step} onChange={(w) => change({ w: Math.max(0.1, w) })} />}
            <Num label="Turn °" value={item.rot} min={-180} max={180} step={5} onChange={(rot) => change({ rot })} />
            <Num label={`Across ${unit}`} value={item.x} min={-100000} max={100000} step={step} onChange={(x) => change({ x })} />
            <Num label={`Down ${unit}`} value={item.y} min={-100000} max={100000} step={step} onChange={(y) => change({ y })} />
            <div className="acts">
              <button type="button" onClick={() => change({ x: doc.w / 2 })}>Centre across</button>
              <button type="button" onClick={() => change({ y: doc.h / 2 })}>Centre down</button>
              <button type="button" onClick={() => actions.restack(item.id, 1)}>Bring forward</button>
              <button type="button" onClick={() => actions.restack(item.id, -1)}>Send back</button>
              <button type="button" onClick={() => actions.duplicate(item.id)}>Copy</button>
              <button type="button" onClick={() => actions.remove(item.id)}>Delete</button>
            </div>
          </div>
        </>
      ) : <p className="note">Click anything on the sign to change it. Drag to move it.</p>}

      <h3>The sign</h3>
      <div className="pad">
        <Num label={`Width ${unit}`} value={doc.w} min={0} max={100000} step={step} onChange={(w) => set({ w: Math.max(inch ? 1 : 20, w) })} />
        <Num label={`Height ${unit}`} value={doc.h} min={0} max={100000} step={step} onChange={(h) => set({ h: Math.max(inch ? 1 : 20, h) })} />
        <SegRow label="Units" value={doc.unit} onChange={units} options={[['mm', 'mm'], ['in', 'Inches']]} />
        <Swatches label="Colour" value={doc.bg} onChange={(bg) => set({ bg })} none />
        <Swatches label="Border" value={doc.border} onChange={(border) => set({ border, borderW: border ? doc.borderW || (inch ? 1 : 30) : 0 })} none />
        {doc.border && <Num label={`Border ${unit}`} value={doc.borderW} min={0} max={10000} step={inch ? 0.25 : 5} onChange={(borderW) => set({ borderW: Math.max(0, borderW) })} />}
        <Num label={`Corners ${unit}`} value={doc.radius} min={0} max={10000} step={inch ? 0.5 : 5} onChange={(radius) => set({ radius: Math.max(0, radius) })} />
      </div>

      {doc.items.length > 0 && (
        <>
          <h3>Everything on it</h3>
          <ul className="layers">
            {[...doc.items].reverse().map((i) => (
              <li key={i.id}><button type="button" aria-pressed={i.id === selected} onClick={() => onSelect(i.id)}>{itemName(i)}</button></li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}


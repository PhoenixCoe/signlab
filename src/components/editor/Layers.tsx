'use client';
import { useState, type DragEvent } from 'react';
import type { Built } from '@/engine/layout';
import type { Doc } from '@/engine/model';
import { expand, hide, isLocked, lock, placeAt, rename } from '@/lib/actions';
import { editsOf, isFreeDoc, partName } from '@/lib/fields';
import { Icon } from '../Icon';
import type { Change } from './Fields';

interface Props { doc: Doc; built: Built; selected: string[]; onSelect: (keys: string[]) => void; change: Change }

/** Every piece of the sign, the top one first, with the ones taken off at the end. */
export function Layers({ doc, built, selected, onSelect, change }: Props) {
  const edits = editsOf(doc);
  const [over, setOver] = useState<{ key: string; below: boolean } | null>(null);
  const [naming, setNaming] = useState('');
  const [last, setLast] = useState('');
  const keys = built.parts.map((p) => p.key);
  const rows = [...keys].reverse();
  const gone = edits.hidden.filter((k) => !keys.includes(k));

  const click = (key: string, e: { shiftKey: boolean; metaKey: boolean; ctrlKey: boolean }) => {
    const tied = expand(doc, [key]);
    if (e.shiftKey && last && rows.includes(last)) {
      const [a, b] = [rows.indexOf(last), rows.indexOf(key)].sort((x, y) => x - y);
      onSelect([...new Set([...selected, ...rows.slice(a, b + 1)])]);
    } else if (e.metaKey || e.ctrlKey) onSelect(selected.includes(key) ? selected.filter((k) => !tied.includes(k)) : [...selected, ...tied]);
    else onSelect([...tied.filter((k) => k !== key), key]);
    setLast(key);
  };

  const drop = (e: DragEvent, target: string, below: boolean) => {
    const from = e.dataTransfer.getData('application/x-signlab-layer');
    setOver(null);
    if (!from || from === target) return;
    e.preventDefault();
    // `rows` runs from the top, the order list from the bottom.
    const at = keys.indexOf(target) + (below ? 0 : 1);
    change((d) => placeAt(d, built, from, keys.indexOf(from) < at ? at - 1 : at));
  };

  const row = (key: string, off: boolean) => {
    const { kind, name } = partName(doc, key);
    const locked = isLocked(doc, key);
    const on = selected.includes(key);
    const tied = edits.groups?.some((g) => g.includes(key));
    return (
      <li key={key} className={`${on ? 'on' : ''}${off ? ' off' : ''}${over?.key === key ? (over.below ? ' drop-below' : ' drop-above') : ''}`}
        draggable={!off && naming !== key}
        onDragStart={(e) => { e.dataTransfer.setData('application/x-signlab-layer', key); e.dataTransfer.effectAllowed = 'move'; }}
        onDragOver={(e) => { if (!e.dataTransfer.types.includes('application/x-signlab-layer')) return; e.preventDefault(); const r = e.currentTarget.getBoundingClientRect(); setOver({ key, below: e.clientY > r.top + r.height / 2 }); }}
        onDragLeave={() => setOver((o) => (o?.key === key ? null : o))}
        onDrop={(e) => drop(e, key, e.clientY > e.currentTarget.getBoundingClientRect().top + e.currentTarget.getBoundingClientRect().height / 2)}>
        {naming === key ? (
          <input className="l-edit" autoFocus defaultValue={name} aria-label="Layer name" data-own-undo maxLength={40}
            onBlur={(e) => { change((d) => rename(d, key, e.target.value)); setNaming(''); }}
            onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') { e.currentTarget.value = name; e.currentTarget.blur(); } }} />
        ) : (
          <button type="button" className="l-name" onClick={(e) => !off && click(key, e)} onDoubleClick={() => !off && setNaming(key)} title="Double-click to rename">
            <b>{name || kind}</b><small>{name ? kind : ''}{tied ? `${name ? ' · ' : ''}Tied together` : ''}</small>
          </button>
        )}
        {!off && (
          <button type="button" className={`l-ic${locked ? ' is' : ''}`} aria-pressed={locked} aria-label={`${locked ? 'Unlock' : 'Lock'} ${name || kind}`} title={locked ? 'Locked: it cannot be picked on the sign' : 'Lock'}
            onClick={() => change((d) => lock(d, [key], !locked))}><Icon name={locked ? 'lock' : 'unlock'} size={15} /></button>
        )}
        <button type="button" className="l-ic" aria-label={`${off ? 'Show' : 'Hide'} ${name || kind}`} title={off ? 'Show' : 'Hide'}
          onClick={() => { change((d) => hide(d, [key], !off)); if (!off) onSelect(selected.filter((k) => k !== key)); }}>
          <Icon name={off ? 'off' : 'eye'} size={16} />
        </button>
      </li>
    );
  };
  if (!rows.length && !gone.length) return <p className="hint">{isFreeDoc(doc) ? 'Nothing on the sign yet. Add text, a shape or a sign.' : 'This sign is drawn in one piece.'}</p>;
  return (
    <>
      <ul className="layers" aria-label="Layers, top one first">{rows.map((k) => row(k, false))}{gone.map((k) => row(k, true))}</ul>
      <p className="hint">Drag a layer to change which one sits on top. Shift or Ctrl click picks several.</p>
    </>
  );
}

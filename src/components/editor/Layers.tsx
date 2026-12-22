'use client';
import { useMemo, useState, type DragEvent } from 'react';
import type { Built } from '@/engine/layout';
import type { Doc } from '@/engine/model';
import { arrange, duplicate, expand, hide, isLocked, lock, placeAt, removeMany, rename, tie, untie, tiedTogether } from '@/lib/actions';
import { nodeToSvg, type Node } from '@/engine/scene';
import { editsOf, findItem, isFreeDoc, partName } from '@/lib/fields';
import { reparent } from '@/lib/frames';
import { Icon } from '../Icon';
import type { Change } from './Fields';

/** One piece drawn on its own, from the sign's own drawing, with the turns and moves of what holds it. */
function Thumb({ built, k }: { built: Built; k: string }) {
  const p = built.parts.find((v) => v.key === k);
  const svg = useMemo(() => {
    const find = (list: Node[], tfs: string[]): string | null => {
      for (const n of list) {
        if (n.k !== 'group') continue;
        const here = n.tf ? [...tfs, n.tf] : tfs;
        if (n.id === k) return here.slice(0, tfs.length).reduceRight((inner, tf) => `<g transform="${tf}">${inner}</g>`, nodeToSvg(n));
        const got = find(n.nodes, here);
        if (got) return got;
      }
      return null;
    };
    return find(built.nodes, []);
  }, [built, k]);
  if (!p || !svg || p.box.w <= 0 || p.box.h <= 0) return <span className="l-th" aria-hidden="true" />;
  const pad = Math.max(p.box.w, p.box.h) * 0.06;
  return <span className="l-th" aria-hidden="true"><svg viewBox={`${p.box.x - pad} ${p.box.y - pad} ${p.box.w + 2 * pad} ${p.box.h + 2 * pad}`} preserveAspectRatio="xMidYMid meet" dangerouslySetInnerHTML={{ __html: svg }} /></span>;
}

interface Props { doc: Doc; built: Built; selected: string[]; onSelect: (keys: string[]) => void; change: Change }

/** Every piece of the sign, the top one first, with the ones taken off at the end. */
export function Layers({ doc, built, selected, onSelect, change }: Props) {
  const edits = editsOf(doc);
  const [over, setOver] = useState<{ key: string; zone: 'in' | 'above' | 'below' } | null>(null);
  const [naming, setNaming] = useState('');
  const [last, setLast] = useState('');
  const [find, setFind] = useState('');
  const keys = built.parts.map((p) => p.key);
  // Top first; what is on a board is listed under it.
  const flat = [...keys].reverse();
  const parentOf = (k: string) => { const p = findItem(doc, k)?.parent; return p && keys.includes(p) ? p : ''; };
  const rows = flat.flatMap((k) => (parentOf(k) ? [] : [k, ...flat.filter((c) => parentOf(c) === k)]));
  const match = (k: string) => { const q = find.trim().toLowerCase(); if (!q) return true; const n = partName(doc, k, built); return `${n.name} ${n.kind}`.toLowerCase().includes(q); };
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

  const isBoard = (k: string) => findItem(doc, k)?.kind === 'frame';
  /** Dropped on a board's middle, a layer goes onto the board; at the edges it goes above or below. */
  const zoneOf = (key: string, e: { clientY: number; currentTarget: Element }): 'in' | 'above' | 'below' => {
    const r = e.currentTarget.getBoundingClientRect();
    if (isBoard(key) && e.clientY > r.top + r.height / 3 && e.clientY < r.bottom - r.height / 3) return 'in';
    return e.clientY > r.top + r.height / 2 ? 'below' : 'above';
  };
  const drop = (e: DragEvent, target: string, zone: 'in' | 'above' | 'below') => {
    const from = e.dataTransfer.getData('application/x-signlab-layer');
    setOver(null);
    if (!from || from === target) return;
    e.preventDefault();
    if (zone === 'in') { change((d) => reparent(d, from, target)); return; }
    // `rows` runs from the top, the order list from the bottom.
    const at = keys.indexOf(target) + (zone === 'below' ? 0 : 1);
    change((d) => {
      const moved = placeAt(d, built, from, keys.indexOf(from) < at ? at - 1 : at);
      // Next to something on a board puts it on that board; next to anything else takes it off its board.
      return isBoard(from) ? moved : reparent(moved, from, parentOf(target));
    });
  };

  // Pieces that look alike are told apart by a number.
  const base = (k: string) => partName(doc, k, built).name;
  const count = new Map<string, number>();
  keys.forEach((k) => count.set(base(k), (count.get(base(k)) ?? 0) + 1));
  const seen = new Map<string, number>();
  const label = (k: string) => { const n = base(k); if (!n || (count.get(n) ?? 0) < 2 || !k.startsWith('art.')) return n; const i = (seen.get(n) ?? 0) + 1; seen.set(n, i); return `${n} ${i}`; };
  const row = (key: string, off: boolean) => {
    const { kind } = partName(doc, key, built);
    const name = label(key);
    const locked = isLocked(doc, key);
    const on = selected.includes(key);
    const tied = edits.groups?.some((g) => g.includes(key));
    return (
      <li key={key} className={`${on ? 'on' : ''}${off ? ' off' : ''}${parentOf(key) ? ' child' : ''}${isBoard(key) ? ' board' : ''}${over?.key === key ? ` drop-${over.zone}` : ''}`}
        draggable={!off && naming !== key}
        onDragStart={(e) => { e.dataTransfer.setData('application/x-signlab-layer', key); e.dataTransfer.effectAllowed = 'move'; }}
        onDragOver={(e) => { if (!e.dataTransfer.types.includes('application/x-signlab-layer')) return; e.preventDefault(); setOver({ key, zone: zoneOf(key, e) }); }}
        onDragLeave={() => setOver((o) => (o?.key === key ? null : o))}
        onDrop={(e) => drop(e, key, zoneOf(key, e))}>
        {naming === key ? (
          <input className="l-edit" autoFocus defaultValue={name} aria-label="Layer name" data-own-undo maxLength={40}
            onBlur={(e) => { change((d) => rename(d, key, e.target.value)); setNaming(''); }}
            onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') { e.currentTarget.value = name; e.currentTarget.blur(); } }} />
        ) : (
          <><Thumb built={built} k={key} />
          <button type="button" className="l-name" onClick={(e) => !off && click(key, e)} onDoubleClick={() => !off && setNaming(key)} title="Double-click to rename">
            <b>{name || kind}</b><small>{name ? kind : ''}{tied ? `${name ? ' · ' : ''}Tied together` : ''}</small>
          </button></>
        )}
        {!off && (
          <button type="button" className={`l-ic${locked ? ' is' : ''}`} aria-pressed={locked} aria-label={`${locked ? 'Unlock' : 'Lock'} ${name || kind}`} title={locked ? 'Locked: it cannot be picked on the sign' : 'Lock'}
            onClick={() => change((d) => lock(d, [key], !locked))}><Icon name={locked ? 'lock' : 'unlock'} size={15} /></button>
        )}
        <button type="button" className="l-ic" aria-label={`${off ? 'Show' : 'Hide'} ${name || kind}`} title={off ? 'Show' : 'Hide. Alt click shows only this one'}
          onClick={(e) => { if (e.altKey && !off) { const others = keys.filter((k) => k !== key); change((d) => hide(d, others, !others.every((k) => edits.hidden.includes(k)))); return; } change((d) => hide(d, [key], !off)); if (!off) onSelect(selected.filter((k) => k !== key)); }}>
          <Icon name={off ? 'off' : 'eye'} size={16} />
        </button>
      </li>
    );
  };
  if (!rows.length && !gone.length) return <p className="hint">{isFreeDoc(doc) ? 'Nothing on the sign yet. Add text, a shape or a sign.' : 'This sign is drawn in one piece.'}</p>;
  const picked = selected.filter((k) => keys.includes(k));
  const none = picked.length === 0;
  const tool = (label: string, icon: string, run: () => void, off = none) => (
    <button type="button" className="l-tool" disabled={off} title={label} aria-label={label} onClick={run}><Icon name={icon as never} size={16} /></button>
  );
  const shown = rows.filter(match);
  return (
    <>
      <div className="l-bar" role="toolbar" aria-label="Layer tools">
        {tool('Bring forward', 'up', () => change((d) => arrange(d, built, picked, 'forward')))}
        {tool('Send backward', 'chev', () => change((d) => arrange(d, built, picked, 'backward')))}
        {tool('Bring to the front', 'front', () => change((d) => arrange(d, built, picked, 'front')))}
        {tool('Send to the back', 'back', () => change((d) => arrange(d, built, picked, 'back')))}
        {tool('Group the picked layers so they move together', 'group', () => change((d) => tie(d, picked)), picked.length < 2)}
        {tool('Ungroup', 'x', () => change((d) => untie(d, picked)), none || !tiedTogether(doc, picked))}
        {tool('Duplicate', 'copy', () => { const r = duplicate(doc, built, picked); change(() => r.doc); onSelect(r.keys); })}
        {tool('Delete', 'bin', () => { change((d) => removeMany(d, picked)); onSelect([]); })}
      </div>
      <label className="l-find"><Icon name="search" size={14} /><input type="search" aria-label="Find a layer" placeholder={`Find among ${rows.length} layers`} value={find} onChange={(e) => setFind(e.target.value)} /></label>
      <ul className="layers" aria-label="Layers, top one first">{shown.map((k) => row(k, false))}{!find && gone.map((k) => row(k, true))}</ul>
      {find && !shown.length && <p className="hint">No layer matches.</p>}
      <p className="hint">Drag a layer to change which sits on top, or drop it on a board to put it on that board. Shift or Ctrl click picks several. Double-click a name to rename it. Alt click an eye to show only that layer.</p>
    </>
  );
}

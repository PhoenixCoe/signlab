'use client';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type DragEvent, type PointerEvent } from 'react';
import type { Built } from '@/engine/layout';
import { drawItem } from '@/engine/free';
import type { Doc, FreeItem } from '@/engine/model';
import type { Rect } from '@/engine/parts';
import { sceneToSvg, type Box } from '@/engine/scene';
import { editsOf, findItem, moveBy, removePart, setItem, type Field } from '@/lib/fields';
import type { Change } from './Fields';

export const DRAG_TYPE = 'application/x-signlab';
export type TextField = Extract<Field, { t: 'text' }>;

export interface CanvasProps {
  doc: Doc; built: Built; selected: string; onSelect: (key: string) => void; change: Change;
  snap: boolean; zoom: number; caption: string;
  /** The words of the picked part that can be typed straight onto the sign. */
  words: TextField[];
  onDrop: (data: string, x: number, y: number) => void;
}

/** The grid a sign snaps to: one stroke width in the UK, an inch in the US, millimetres on a blank one. */
export function gridOf(built: Built): { minor: number; major: number } {
  if (built.unit === 'sw') return { minor: 1, major: 8 };
  if (built.unit === 'in') return { minor: 1, major: 12 };
  return built.w > 1500 ? { minor: 25, major: 100 } : { minor: 10, major: 50 };
}

type Grab = 'move' | 'arm' | 'size' | 'turn' | 'pan';
interface Drag {
  mode: Grab; key: string; px: number; py: number; s: number; base: Doc; box: Rect; moved: boolean; tag: string;
  item?: FreeItem; prop?: string; left: number; top: number;
}

const inside = (b: Rect, x: number, y: number, pad = 0) => x >= b.x - pad && x <= b.x + b.w + pad && y >= b.y - pad && y <= b.y + b.h + pad;
const area = (b: Rect) => b.w * b.h;
const lineBreak = /[\n|]/;

export function Canvas({ doc, built, selected, onSelect, change, snap, zoom, caption, words, onDrop }: CanvasProps) {
  const stage = useRef<HTMLDivElement>(null);
  const paper = useRef<HTMLDivElement>(null);
  const area_ = useRef<HTMLTextAreaElement>(null);
  const drag = useRef<Drag | null>(null);
  const [room, setRoom] = useState({ w: 800, h: 500 });
  const [frozen, setFrozen] = useState<number | null>(null);
  const [hover, setHover] = useState('');
  const [typing, setTyping] = useState<{ key: string; prop: string } | null>(null);
  const [draft, setDraft] = useState<string | null>(null);
  const [caret, setCaret] = useState(0);

  useLayoutEffect(() => {
    const el = stage.current!;
    const read = () => setRoom({ w: el.clientWidth, h: el.clientHeight });
    read();
    const watch = new ResizeObserver(read);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);

  const small = room.w < 560;
  const padX = small ? 24 : 110, padY = small ? 88 : 130;
  const fit = Math.max(0.0001, Math.min((room.w - padX) / built.w, (room.h - padY) / built.h));
  const s = frozen ?? fit * zoom;
  const sw = built.w * s, sh = built.h * s;
  const bw = Math.max(room.w, sw + padX), bh = Math.max(room.h, sh + padY);
  const ox = Math.round((bw - sw) / 2), oy = Math.round((bh - sh) / 2);
  const grid = gridOf(built);
  const art = useMemo(() => sceneToSvg(built, { named: true }), [built]);

  const field = typing && typing.key === selected ? words.find((f) => f.prop === typing.prop) : undefined;
  const value = field ? draft ?? field.value : '';
  useEffect(() => { if (typing && typing.key !== selected) { setTyping(null); setDraft(null); } }, [selected, typing]);
  const boxOf = (key: string) => built.parts.find((p) => p.key === key)?.box;
  const toSign = (e: { clientX: number; clientY: number }) => {
    const r = paper.current!.getBoundingClientRect();
    return { x: (e.clientX - r.left) / s, y: (e.clientY - r.top) / s };
  };

  /** What is under the pointer: lettering first, then whatever is painted there, then anything small. */
  function hit(e: { clientX: number; clientY: number }): { key: string; prop?: string; tile?: Box } | null {
    const p = toSign(e);
    const known = new Set(built.parts.map((v) => v.key));
    const tile = built.tiles.filter((t) => t.field && known.has(t.field) && inside(t, p.x, p.y, 3 / s)).sort((a, b) => area(a) - area(b))[0];
    if (tile) return { key: tile.field!, prop: tile.prop, tile };
    for (const el of document.elementsFromPoint(e.clientX, e.clientY)) {
      const g = el.closest('[data-part]');
      if (g && paper.current!.contains(g)) return { key: g.getAttribute('data-part')! };
    }
    const little = built.parts.filter((v) => area(v.box) < built.w * built.h * 0.12 && inside(v.box, p.x, p.y, 4 / s)).sort((a, b) => area(a.box) - area(b.box))[0];
    return little ? { key: little.key } : null;
  }

  /** Puts the typing cursor into one line of lettering, at the letter clicked. */
  function type(key: string, prop: string, tile: Box, x: number) {
    const lines = built.tiles.filter((t) => t.field === key && t.prop === prop).sort((a, b) => a.y - b.y || a.x - b.x);
    const line = Math.max(0, lines.indexOf(tile));
    const col = Math.round(Math.max(0, Math.min(1, (x - tile.x) / (tile.w || 1))) * (tile.str?.length ?? 0));
    setTyping({ key, prop });
    setDraft(null);
    // Focus now, while this is still the click, so that a phone brings its keyboard up.
    const el = area_.current!;
    el.focus({ preventScroll: true });
    requestAnimationFrame(() => {
      const parts = el.value.split(lineBreak);
      const before = parts.slice(0, Math.min(line, parts.length - 1)).reduce((n, v) => n + v.length + 1, 0);
      const at = before + Math.min(col, parts[Math.min(line, parts.length - 1)]?.length ?? 0);
      el.setSelectionRange(at, at);
      setCaret(at);
    });
  }

  function down(e: PointerEvent<HTMLDivElement>) {
    if (e.button !== 0) return;
    const grab = (e.target as HTMLElement).dataset.grab as Grab | undefined;
    const el = stage.current!;
    const start = { px: e.clientX, py: e.clientY, s, base: doc, moved: false, left: el.scrollLeft, top: el.scrollTop, box: { x: 0, y: 0, w: 0, h: 0 } };
    e.preventDefault();
    const at = (mode: Grab, key: string, more: Partial<Drag> = {}) => {
      drag.current = { ...start, mode, key, box: boxOf(key) ?? start.box, tag: `drag:${key}:${Date.now()}`, ...more };
      e.currentTarget.setPointerCapture(e.pointerId);
    };
    if (grab && selected) { at(grab, selected, { item: findItem(doc, selected) }); return; }
    const found = hit(e);
    (document.activeElement as HTMLElement | null)?.blur();
    setTyping(null);
    setDraft(null);
    if (!found) { onSelect(''); at('pan', ''); return; }
    onSelect(found.key);
    const arm = /^arm\.exits\.(\d+)$/.test(found.key);
    at(arm ? 'arm' : 'move', found.key, { prop: found.prop });
  }

  function move(e: PointerEvent<HTMLDivElement>) {
    const d = drag.current;
    if (!d) {
      if (e.pointerType === 'mouse') setHover((e.target as HTMLElement).dataset.grab ? '' : hit(e)?.key ?? '');
      return;
    }
    if (!d.moved && Math.hypot(e.clientX - d.px, e.clientY - d.py) < 4) return;
    if (!d.moved) { d.moved = true; setFrozen(d.s); setHover(''); }
    const g = grid.minor;
    const near = (v: number) => (snap && !e.altKey ? Math.round(v / g) * g : Math.round(v * 100) / 100);
    if (d.mode === 'pan') {
      stage.current!.scrollLeft = d.left - (e.clientX - d.px);
      stage.current!.scrollTop = d.top - (e.clientY - d.py);
    } else if (d.mode === 'move') {
      const dx = (e.clientX - d.px) / d.s, dy = (e.clientY - d.py) / d.s;
      // A drag along one way stays dead level: the other way only snaps once it has really moved.
      const along = (from: number, by: number) => (snap && !e.altKey && Math.abs(by) < g / 2 ? 0 : near(from + by) - from);
      const mx = along(d.box.x, dx), my = along(d.box.y, dy);
      change(() => moveBy(d.base, d.key, mx, my), d.tag);
    } else if (d.mode === 'arm') {
      const i = Number(d.key.split('.').pop());
      const pivot = built.parts.find((v) => v.key === d.key)?.pivot;
      if (!pivot) return;
      const p = toSign(e);
      const off = editsOf(doc).moves[d.key] ?? [0, 0];
      const turn = (Math.atan2(p.x - pivot[0] - off[0], -(p.y - pivot[1] - off[1])) * 180) / Math.PI;
      const bearing = Math.max(-135, Math.min(135, Math.round(turn / 5) * 5));
      change((now) => ({ ...now, uk: { ...now.uk, exits: now.uk.exits.map((x, j) => (j === i ? { ...x, bearing } : x)) } }), d.tag);
    } else if (d.item) {
      const it = d.item, p = toSign(e);
      const dx = p.x - it.x, dy = p.y - it.y;
      if (d.mode === 'turn') {
        const a = ((Math.atan2(dy, dx) * 180) / Math.PI + 450) % 360;
        const step = e.shiftKey ? 1 : 5;
        change(() => setItem(d.base, it.id, { rot: Math.round((a > 180 ? a - 360 : a) / step) * step }), d.tag);
        return;
      }
      const r = (-it.rot * Math.PI) / 180;
      const lx = Math.abs(dx * Math.cos(r) - dy * Math.sin(r)), ly = Math.abs(dx * Math.sin(r) + dy * Math.cos(r));
      const size = drawItem(it);
      const fx = lx / (size.w / 2 || 1), fy = ly / (size.h / 2 || 1);
      const least = built.unit === 'in' ? 0.25 : 1;
      const grow = (v: number, f: number) => Math.max(least, near(v * f) || least);
      const same = Math.max(fx, fy);
      const next: Partial<FreeItem> = it.kind === 'shape'
        ? e.shiftKey ? { w: grow(it.w, same), h: grow(it.h, same) } : { w: grow(it.w, fx), h: grow(it.h, fy) }
        : it.kind === 'sign' ? { w: grow(it.w, same) } : { h: Math.max(least, Math.round(it.h * same * 10) / 10) };
      change(() => setItem(d.base, it.id, next), d.tag);
    }
  }

  function up(e: PointerEvent<HTMLDivElement>) {
    const d = drag.current;
    drag.current = null;
    setFrozen(null);
    if (!d || d.moved || d.mode === 'pan' || e.type === 'pointercancel') return;
    const found = hit(e);
    if (found?.key === d.key && found.prop && found.tile) type(found.key, found.prop, found.tile, toSign(e).x);
  }

  // Arrow keys nudge what is picked, Delete takes it off, Escape lets go of it, Enter types into it.
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      // Keys pressed in a box over the page belong to that box, never to the sign behind it.
      if (!selected || e.metaKey || e.ctrlKey || document.querySelector('dialog[open]') || t.closest('input, textarea, select, [role="combobox"]')) return;
      const step = grid.minor * (e.shiftKey ? 8 : 1);
      const by: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
      if (by[e.key]) change((d) => moveBy(d, selected, ...by[e.key]), `nudge:${selected}`);
      else if (e.key === 'Delete' || e.key === 'Backspace') { change((d) => removePart(d, selected)); onSelect(''); }
      else if (e.key === 'Escape') onSelect('');
      else if (e.key === 'Enter') {
        const tile = built.tiles.find((v) => v.field === selected && v.prop && words.some((f) => f.prop === v.prop));
        if (!tile || t.closest('button, a')) return;
        type(selected, tile.prop!, tile, tile.x + tile.w);
      } else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });

  // ---------------------------------------------------------------- drawing what is picked
  const px = (b: Rect, pad = 0): CSSProperties => ({ left: ox + b.x * s - pad, top: oy + b.y * s - pad, width: b.w * s + 2 * pad, height: b.h * s + 2 * pad });
  const item = selected ? findItem(doc, selected) : undefined;
  const size = item ? drawItem(item) : undefined;
  const sel = item && size ? { x: item.x - size.w / 2, y: item.y - size.h / 2, w: size.w, h: size.h } : boxOf(selected);
  const moved = Object.entries(editsOf(doc).moves).flatMap(([key, [dx, dy]]) => {
    const b = boxOf(key);
    return b ? [{ key, b: { ...b, x: b.x - dx, y: b.y - dy } }] : [];
  });
  const hovered = hover && hover !== selected ? boxOf(hover) : undefined;
  const pad = 5;

  let mark: CSSProperties | undefined;
  if (field && typing) {
    const before = value.slice(0, caret).split(lineBreak);
    const lines = built.tiles.filter((t) => t.field === typing.key && t.prop === typing.prop).sort((a, b) => a.y - b.y || a.x - b.x);
    const tile = lines[Math.min(before.length - 1, lines.length - 1)];
    const whole = value.split(lineBreak)[before.length - 1]?.length ?? 0;
    if (tile) mark = { left: ox + (tile.x + tile.w * (whole ? before[before.length - 1].length / whole : 1)) * s - 1, top: oy + tile.y * s, height: tile.h * s };
  }

  const lines = (cell: number, alpha: number) => [`linear-gradient(to right, rgba(23,23,23,${alpha}) 1px, transparent 1px)`, `linear-gradient(to bottom, rgba(23,23,23,${alpha}) 1px, transparent 1px)`].map((image) => ({ image, size: `${cell}px ${cell}px` }));
  const layers = [...lines(grid.major * s, 0.13), ...(grid.minor * s >= 5 ? lines(grid.minor * s, 0.055) : [])];
  const ground: CSSProperties = { width: bw, height: bh, backgroundImage: layers.map((l) => l.image).join(', '), backgroundSize: layers.map((l) => l.size).join(', '), backgroundPosition: `${ox}px ${oy}px` };

  const drop = (e: DragEvent) => {
    const data = e.dataTransfer.getData(DRAG_TYPE);
    if (!data) return;
    e.preventDefault();
    const p = toSign(e);
    const near = (v: number) => (snap ? Math.round(v / grid.minor) * grid.minor : v);
    onDrop(data, near(p.x), near(p.y));
  };

  return (
    <div className="stage" ref={stage} onDragOver={(e) => { if (e.dataTransfer.types.includes(DRAG_TYPE)) e.preventDefault(); }} onDrop={drop}>
      <div className={`board${hover ? ' over' : ''}`} style={ground} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onPointerLeave={() => setHover('')}>
        <div className="paper" ref={paper} style={{ position: 'absolute', left: ox, top: oy, width: sw, height: sh }}>
          <div className="art" role="img" aria-label="Your sign" style={{ width: sw, height: sh }} dangerouslySetInnerHTML={{ __html: art }} />
        </div>
        {moved.map((m) => <i key={m.key} className="ghost" style={px(m.b, pad)} />)}
        {hovered && <i className="hovbox" style={px(hovered, pad)} />}
        {sel && (
          <div className="selbox" style={{ ...px(sel, pad), transform: item?.rot ? `rotate(${item.rot}deg)` : undefined }}>
            {item && (['nw', 'ne', 'sw', 'se'] as const).map((c) => <span key={c} className={`handle ${c}`} data-grab="size" />)}
            {item && item.kind !== 'sign' && <><i className="knob-line" /><span className="knob" data-grab="turn" title="Drag to turn" /></>}
          </div>
        )}
        {mark && <i key={caret} className="caret" style={mark} />}
        <p className="dim" style={{ top: oy + sh + 16 }}>{caption}</p>
        <textarea ref={area_} className="typing" aria-label={field?.label ?? 'Words on the sign'} tabIndex={-1} value={value} spellCheck={false}
          style={{ left: ox + (sel ? sel.x * s : 0), top: oy + (sel ? sel.y * s : 0) }}
          onChange={(e) => { if (!field) return; const v = e.target.value; setDraft(v); setCaret(e.target.selectionStart); change((d) => field.set(d, v), `type:${selected}:${field.label}`); }}
          onSelect={(e) => setCaret(e.currentTarget.selectionStart)}
          onBlur={() => { setTyping(null); setDraft(null); }}
          onKeyDown={(e) => { if (e.key === 'Escape' || (e.key === 'Enter' && !field?.lines)) { e.preventDefault(); e.currentTarget.blur(); } }} />
      </div>
    </div>
  );
}

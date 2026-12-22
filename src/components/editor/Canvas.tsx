'use client';
import { useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type DragEvent, type PointerEvent, type Ref } from 'react';
import type { Built } from '@/engine/layout';
import { drawItem } from '@/engine/free';
import type { Doc, FreeItem } from '@/engine/model';
import type { Rect } from '@/engine/parts';
import { sceneToSvg, type Box } from '@/engine/scene';
import { boxesOf, expand, growthOf, growToFit, moveMany, union } from '@/lib/actions';
import { editsOf, findItem, setItem, withEdits, type Field } from '@/lib/fields';
import type { Change } from './Fields';

export const DRAG_TYPE = 'application/x-signlab';
export type TextField = Extract<Field, { t: 'text' }>;

/** What the rest of the editor can ask the sign view to do. */
export interface View {
  zoomBy: (factor: number) => void;
  fit: () => void;
  toSelection: () => void;
  /** Puts the typing cursor at the end of the words of what is picked, when it has some. */
  edit: () => boolean;
}
export const MIN_ZOOM = 0.1, MAX_ZOOM = 16;

export interface CanvasProps {
  doc: Doc; built: Built; selected: string[]; onSelect: (keys: string[]) => void; change: Change;
  snap: boolean; caption: string;
  /** The words of the picked part that can be typed straight onto the sign. */
  words: TextField[];
  onDrop: (data: string, x: number, y: number) => void;
  onFiles?: (files: File[], x: number, y: number) => void;
  onMenu: (x: number, y: number) => void;
  onZoomed: (percent: number) => void;
  view: Ref<View>;
}

/** The grid a sign snaps to: one stroke width in the UK, an inch in the US, millimetres on a blank one. */
export function gridOf(built: Built): { minor: number; major: number } {
  if (built.unit === 'sw') return { minor: 1, major: 8 };
  if (built.unit === 'in') return { minor: 1, major: 12 };
  return built.w > 1500 ? { minor: 25, major: 100 } : { minor: 10, major: 50 };
}

type Grab = 'move' | 'arm' | 'size' | 'turn' | 'scale' | 'pan' | 'marquee';
interface Drag {
  mode: Grab; keys: string[]; px: number; py: number; s: number; base: Doc; box: Rect; moved: boolean; tag: string;
  item?: FreeItem; prop?: string; left: number; top: number; add: boolean; clicked?: string; tile?: Box;
  /** Where each picked part started, and the box round them all. */
  boxes: Rect[];
  /** The size a resized part started at. */
  k0: number; sx: number; sy: number;
}

const inside = (b: Rect, x: number, y: number, pad = 0) => x >= b.x - pad && x <= b.x + b.w + pad && y >= b.y - pad && y <= b.y + b.h + pad;
const area = (b: Rect) => b.w * b.h;
const meets = (a: Rect, b: Rect) => a.x <= b.x + b.w && a.x + a.w >= b.x && a.y <= b.y + b.h && a.y + a.h >= b.y;
const lineBreak = /[\n|]/;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export function Canvas({ doc, built, selected, onSelect, change, snap, caption, words, onDrop, onFiles, onMenu, onZoomed, view }: CanvasProps) {
  const stage = useRef<HTMLDivElement>(null);
  const paper = useRef<HTMLDivElement>(null);
  const area_ = useRef<HTMLTextAreaElement>(null);
  const drag = useRef<Drag | null>(null);
  const fingers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ dist: number; zoom: number } | null>(null);
  const [room, setRoom] = useState({ w: 800, h: 500 });
  const [zoom, setZoom] = useState(1);
  const [frozen, setFrozen] = useState<number | null>(null);
  const [hover, setHover] = useState<{ key: string; text: boolean } | null>(null);
  const [typing, setTyping] = useState<{ key: string; prop: string } | null>(null);
  const [draft, setDraft] = useState<string | null>(null);
  const [caret, setCaret] = useState(0);
  const [marquee, setMarquee] = useState<Rect | null>(null);
  const [guides, setGuides] = useState<{ xs: number[]; ys: number[] }>({ xs: [], ys: [] });
  const [home, setHome] = useState(false);
  const [space, setSpace] = useState(false);
  const [tick, setTick] = useState(0);

  const primary = selected[selected.length - 1] ?? '';
  const edits = editsOf(doc);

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

  // ------------------------------------------------------------ zoom and pan
  /** Where the sign was under the pointer when the zoom began, so it can be kept there. */
  const anchor = useRef<{ sx: number; sy: number; cx: number; cy: number } | null>(null);
  const live = useRef({ s, ox, oy, fit, room, zoom });
  live.current = { s, ox, oy, fit, room, zoom };

  const zoomTo = (next: number, at?: { x: number; y: number }) => {
    const l = live.current, el = stage.current!;
    const z = clamp(next, MIN_ZOOM, MAX_ZOOM);
    if (Math.abs(z - l.zoom) < 1e-6) return;
    const r = el.getBoundingClientRect();
    const cx = at ? at.x - r.left : l.room.w / 2, cy = at ? at.y - r.top : l.room.h / 2;
    anchor.current = { sx: (el.scrollLeft + cx - l.ox) / l.s, sy: (el.scrollTop + cy - l.oy) / l.s, cx, cy };
    setZoom(z);
  };
  useLayoutEffect(() => {
    const a = anchor.current, el = stage.current;
    anchor.current = null;
    if (a && el) { el.scrollLeft = ox + a.sx * s - a.cx; el.scrollTop = oy + a.sy * s - a.cy; }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zoom, tick]);
  useEffect(() => onZoomed(Math.round(zoom * 100)), [zoom, onZoomed]);

  const lookAt = (b: Rect, z: number) => {
    anchor.current = { sx: b.x + b.w / 2, sy: b.y + b.h / 2, cx: room.w / 2, cy: room.h / 2 };
    setZoom(clamp(z, MIN_ZOOM, MAX_ZOOM));
    setTick((t) => t + 1);
  };
  useImperativeHandle(view, () => ({
    zoomBy: (f) => zoomTo(live.current.zoom * f),
    fit: () => lookAt({ x: 0, y: 0, w: built.w, h: built.h }, 1),
    toSelection: () => {
      const b = union(boxesOf(built, selected));
      if (b && b.w > 0 && b.h > 0) lookAt(b, Math.min((room.w - 140) / (b.w * fit), (room.h - 140) / (b.h * fit)));
      else lookAt({ x: 0, y: 0, w: built.w, h: built.h }, 1);
    },
    edit: () => {
      if (selected.length !== 1) return false;
      const tile = built.tiles.find((v) => v.field === primary && v.prop && words.some((f) => f.prop === v.prop));
      if (!tile) return false;
      type(primary, tile.prop!, tile, tile.x + tile.w);
      return true;
    },
  }));

  // The scroll wheel: a notch zooms 10%, with Shift 1%, with Ctrl or Cmd 25%; Alt moves the view instead.
  useEffect(() => {
    const el = stage.current!;
    const wheel = (e: WheelEvent) => {
      const unit = e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1;
      const dy = (e.deltaY || e.deltaX) * unit, dx = e.deltaX * unit;
      if (e.altKey) { el.scrollTop += dy; el.scrollLeft += e.shiftKey && !e.deltaX ? dy : dx; e.preventDefault(); return; }
      if (!e.ctrlKey && !e.metaKey && !e.shiftKey && Math.abs(dx) > Math.abs(dy)) { el.scrollLeft += dx; e.preventDefault(); return; }
      const rate = e.ctrlKey || e.metaKey ? 1.25 : e.shiftKey ? 1.01 : 1.1;
      e.preventDefault();
      zoomTo(live.current.zoom * rate ** (-dy / 100), { x: e.clientX, y: e.clientY });
    };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Holding Space turns the pointer into a hand.
  useEffect(() => {
    const ok = (e: KeyboardEvent) => !(e.target as HTMLElement).closest('input, textarea, select, button, [role="combobox"]');
    const down = (e: KeyboardEvent) => { if (e.code === 'Space' && ok(e)) { setSpace(true); e.preventDefault(); } };
    const up = (e: KeyboardEvent) => { if (e.code === 'Space') setSpace(false); };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); };
  }, []);

  // ------------------------------------------------------------ typing
  const field = typing && typing.key === primary && selected.length === 1 ? words.find((f) => f.prop === typing.prop) : undefined;
  const value = field ? draft ?? field.value : '';
  useEffect(() => { if (typing && (typing.key !== primary || selected.length !== 1)) { setTyping(null); setDraft(null); } }, [primary, selected.length, typing]);
  const boxOf = (key: string) => built.parts.find((p) => p.key === key)?.box;
  const toSign = (e: { clientX: number; clientY: number }) => {
    const r = paper.current!.getBoundingClientRect();
    return { x: (e.clientX - r.left) / s, y: (e.clientY - r.top) / s };
  };

  /**
   * What is under the pointer. Whatever sits highest wins, so a rectangle laid over some words is picked
   * before them; lettering is found by the box round each line, so the gaps between letters count.
   */
  function hit(e: { clientX: number; clientY: number }): { key: string; prop?: string; tile?: Box } | null {
    const p = toSign(e);
    const rank = new Map(built.parts.map((v, i) => [v.key, i]));
    const locked = new Set(edits.locked);
    let best: { key: string; r: number; tile?: Box } | null = null;
    const offer = (key: string | undefined, tile?: Box) => {
      const r = key === undefined ? undefined : rank.get(key);
      if (key === undefined || r === undefined || locked.has(key)) return;
      if (!best || r > best.r || (r === best.r && tile && !best.tile)) best = { key, r, tile };
    };
    for (const el of document.elementsFromPoint(e.clientX, e.clientY)) {
      const g = el.closest('[data-part]');
      if (g && paper.current!.contains(g)) offer(g.getAttribute('data-part')!);
    }
    for (const t of built.tiles.filter((v) => v.field && inside(v, p.x, p.y, 3 / s)).sort((a, b) => area(a) - area(b))) offer(t.field, t);
    for (const v of built.parts) if (area(v.box) < built.w * built.h * 0.12 && inside(v.box, p.x, p.y, 4 / s)) offer(v.key);
    const found = best as { key: string; tile?: Box } | null;
    return found ? { key: found.key, prop: found.tile?.prop, tile: found.tile } : null;
  }

  /** Puts the typing cursor into one line of lettering, at the letter clicked. */
  function type(key: string, prop: string, tile: Box, x: number) {
    const lines = built.tiles.filter((t) => t.field === key && t.prop === prop).sort((a, b) => a.y - b.y || a.x - b.x);
    const line = Math.max(0, lines.indexOf(tile));
    const col = Math.round(clamp((x - tile.x) / (tile.w || 1), 0, 1) * (tile.str?.length ?? 0));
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

  // ------------------------------------------------------------ pointer
  function down(e: PointerEvent<HTMLDivElement>) {
    fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (fingers.current.size === 2) {
      // A second finger turns whatever was going on into a pinch.
      drag.current = null;
      setFrozen(null);
      setMarquee(null);
      const [a, b] = [...fingers.current.values()];
      pinch.current = { dist: Math.hypot(a.x - b.x, a.y - b.y) || 1, zoom: live.current.zoom };
      return;
    }
    if (e.button === 2) return;
    const grab = (e.target as HTMLElement).dataset.grab as Grab | undefined;
    const el = stage.current!;
    const start: Drag = {
      mode: 'move', keys: [], px: e.clientX, py: e.clientY, s, base: doc, moved: false, left: el.scrollLeft, top: el.scrollTop, box: { x: 0, y: 0, w: 0, h: 0 },
      tag: '', add: e.shiftKey || e.metaKey || e.ctrlKey, boxes: [], k0: 1, sx: 0, sy: 0,
    };
    e.preventDefault();
    const at = (mode: Grab, keys: string[], more: Partial<Drag> = {}) => {
      const boxes = boxesOf(built, keys);
      const p = toSign(e);
      drag.current = {
        ...start, mode, keys, boxes, box: union(boxes) ?? start.box, tag: `drag:${keys.join(',')}:${Date.now()}`, sx: p.x, sy: p.y,
        k0: edits.scale?.[keys[0]] ?? 1, ...more,
      };
      e.currentTarget.setPointerCapture(e.pointerId);
    };
    if (e.button === 1 || space) { (document.activeElement as HTMLElement | null)?.blur(); at('pan', []); return; }
    if (grab && primary) { at(grab, [primary], { item: findItem(doc, primary) }); return; }
    const found = hit(e);
    (document.activeElement as HTMLElement | null)?.blur();
    setTyping(null);
    setDraft(null);
    if (!found) {
      if (!start.add) onSelect([]);
      // A finger on the empty sign moves the view; a mouse draws a box to pick things with.
      at(e.pointerType === 'touch' ? 'pan' : 'marquee', []);
      return;
    }
    const tied = expand(doc, [found.key]);
    let keys: string[];
    if (start.add) keys = selected.includes(found.key) ? selected.filter((k) => !tied.includes(k)) : [...selected.filter((k) => !tied.includes(k)), ...tied.filter((k) => k !== found.key), found.key];
    else if (selected.includes(found.key) && selected.length > 1) keys = selected;
    else keys = [...tied.filter((k) => k !== found.key), found.key];
    onSelect(keys);
    if (start.add && !keys.includes(found.key)) { drag.current = null; return; }
    const arm = keys.length === 1 && /^arm\.exits\.(\d+)$/.test(found.key);
    at(arm ? 'arm' : 'move', keys, { prop: found.prop, clicked: found.key, tile: found.tile });
  }

  function move(e: PointerEvent<HTMLDivElement>) {
    if (fingers.current.has(e.pointerId)) fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch.current && fingers.current.size >= 2) {
      const [a, b] = [...fingers.current.values()];
      const dist = Math.hypot(a.x - b.x, a.y - b.y) || 1;
      zoomTo(pinch.current.zoom * (dist / pinch.current.dist), { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
      return;
    }
    const d = drag.current;
    if (!d) {
      if (e.pointerType === 'mouse') {
        const h = (e.target as HTMLElement).dataset.grab || space ? null : hit(e);
        setHover(h ? { key: h.key, text: !!h.prop } : null);
      }
      return;
    }
    if (!d.moved && Math.hypot(e.clientX - d.px, e.clientY - d.py) < 4) return;
    if (!d.moved) { d.moved = true; if (d.mode !== 'pan' && d.mode !== 'marquee') setFrozen(d.s); setHover(null); }
    const g = grid.minor;
    const free = !snap || e.altKey;
    const near = (v: number) => (free ? Math.round(v * 100) / 100 : Math.round(v / g) * g);
    if (d.mode === 'pan') {
      stage.current!.scrollLeft = d.left - (e.clientX - d.px);
      stage.current!.scrollTop = d.top - (e.clientY - d.py);
    } else if (d.mode === 'marquee') {
      const p = toSign(e);
      setMarquee({ x: Math.min(d.sx, p.x), y: Math.min(d.sy, p.y), w: Math.abs(p.x - d.sx), h: Math.abs(p.y - d.sy) });
    } else if (d.mode === 'move') {
      let dx = (e.clientX - d.px) / d.s, dy = (e.clientY - d.py) / d.s;
      if (e.shiftKey && !d.add) { if (Math.abs(dx) > Math.abs(dy)) dy = 0; else dx = 0; }
      const b = d.box;
      const guideX: number[] = [], guideY: number[] = [];
      let homed = false;
      let snapX = false, snapY = false;
      if (!free) {
        const thr = 7 / d.s;
        // Back to the place the standard puts it: the gold box.
        const off = d.keys.length === 1 && !findItem(d.base, d.keys[0]) ? editsOf(d.base).moves[d.keys[0]] : undefined;
        if (off && Math.hypot(b.x + dx - (b.x - off[0]), b.y + dy - (b.y - off[1])) < Math.max(thr * 2, g * 1.5)) {
          dx = -off[0]; dy = -off[1]; homed = true; snapX = snapY = true;
        }
        if (!homed) {
          const others = built.parts.filter((v) => !d.keys.includes(v.key) && area(v.box) < built.w * built.h * 0.6).map((v) => v.box);
          const xs = [0, built.w / 2, built.w, ...others.flatMap((o) => [o.x, o.x + o.w / 2, o.x + o.w])];
          const ys = [0, built.h / 2, built.h, ...others.flatMap((o) => [o.y, o.y + o.h / 2, o.y + o.h])];
          const pull = (lo: number, size: number, targets: number[]) => {
            let best: { by: number; at: number } | null = null;
            for (const m of [lo, lo + size / 2, lo + size]) for (const t of targets) { const by = t - m; if (Math.abs(by) < thr && (!best || Math.abs(by) < Math.abs(best.by))) best = { by, at: t }; }
            return best;
          };
          const px = pull(b.x + dx, b.w, xs), py = pull(b.y + dy, b.h, ys);
          if (px) { dx += px.by; guideX.push(px.at); snapX = true; }
          if (py) { dy += py.by; guideY.push(py.at); snapY = true; }
        }
        // A drag along one way stays dead level: the other way only snaps once it has really moved.
        if (!snapX) dx = Math.abs(dx) < g / 2 && Math.abs(dy) > g ? 0 : near(b.x + dx) - b.x;
        if (!snapY) dy = Math.abs(dy) < g / 2 && Math.abs(dx) > g ? 0 : near(b.y + dy) - b.y;
      }
      setGuides({ xs: guideX, ys: guideY });
      setHome(homed);
      change(() => moveMany(d.base, d.keys, dx, dy), d.tag);
    } else if (d.mode === 'arm') {
      const i = Number(d.keys[0].split('.').pop());
      const pivot = built.parts.find((v) => v.key === d.keys[0])?.pivot;
      if (!pivot) return;
      const p = toSign(e);
      const off = editsOf(doc).moves[d.keys[0]] ?? [0, 0];
      const turn = (Math.atan2(p.x - pivot[0] - off[0], -(p.y - pivot[1] - off[1])) * 180) / Math.PI;
      const bearing = clamp(Math.round(turn / 5) * 5, -135, 135);
      change((now) => ({ ...now, uk: { ...now.uk, exits: now.uk.exits.map((x, j) => (j === i ? { ...x, bearing } : x)) } }), d.tag);
    } else if (d.mode === 'scale') {
      const c = { x: d.box.x + d.box.w / 2, y: d.box.y + d.box.h / 2 }, p = toSign(e);
      const k = clamp(d.k0 * (Math.hypot(p.x - c.x, p.y - c.y) / (Math.hypot(d.sx - c.x, d.sy - c.y) || 1)), 0.2, 5);
      const key = d.keys[0];
      change(() => { const sc = { ...editsOf(d.base).scale }; if (Math.abs(k - 1) < 0.01) delete sc[key]; else sc[key] = Math.round(k * 100) / 100; return withEdits(d.base, { scale: sc }); }, d.tag);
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
        : it.kind === 'sign' ? { w: grow(it.w, same) }
        : it.kind === 'copy' || it.kind === 'image' ? { w: Math.max(least, it.w * same), h: Math.max(least, it.h * same) }
        : { h: Math.max(least, Math.round(it.h * same * 10) / 10) };
      change(() => setItem(d.base, it.id, next), d.tag);
    }
  }

  function up(e: PointerEvent<HTMLDivElement>) {
    fingers.current.delete(e.pointerId);
    if (pinch.current) { if (fingers.current.size < 2) pinch.current = null; drag.current = null; return; }
    const d = drag.current;
    drag.current = null;
    setFrozen(null);
    setGuides({ xs: [], ys: [] });
    setHome(false);
    const box = marquee;
    setMarquee(null);
    if (!d || e.type === 'pointercancel') return;
    if (d.moved && d.mode !== 'pan' && d.mode !== 'marquee' && growthOf(doc)) change(growToFit, d.tag);
    if (d.mode === 'marquee' && d.moved && box) {
      const known = new Set(edits.locked);
      const inBox = built.parts.filter((v) => !known.has(v.key) && meets(v.box, box) && area(v.box) < built.w * built.h * 0.9).map((v) => v.key);
      const keys = expand(doc, inBox);
      onSelect(d.add ? [...new Set([...selected, ...keys])] : keys);
      return;
    }
    if (d.moved || d.mode === 'pan' || d.mode === 'marquee') return;
    // A plain click on something that was part of a bigger pick narrows the pick to it.
    if (!d.add && d.clicked && d.keys.length > 1) { onSelect(expand(doc, [d.clicked])); return; }
    const found = hit(e);
    if (!d.add && found && found.key === d.clicked && found.prop && found.tile && d.keys.length === 1) type(found.key, found.prop, found.tile, toSign(e).x);
  }

  // ------------------------------------------------------------ drawing what is picked
  const px = (b: Rect, pad = 0): CSSProperties => ({ left: ox + b.x * s - pad, top: oy + b.y * s - pad, width: b.w * s + 2 * pad, height: b.h * s + 2 * pad });
  const item = selected.length === 1 ? findItem(doc, primary) : undefined;
  const size = item ? drawItem(item) : undefined;
  const sel: Rect | null | undefined = item && size ? { x: item.x - size.w / 2, y: item.y - size.h / 2, w: size.w, h: size.h } : union(boxesOf(built, selected));
  const moved = Object.entries(edits.moves).flatMap(([key, [dx, dy]]) => {
    const b = boxOf(key);
    return b ? [{ key, b: { ...b, x: b.x - dx, y: b.y - dy } }] : [];
  });
  const hovered = hover && !selected.includes(hover.key) ? boxOf(hover.key) : undefined;
  const pad = 5;
  const lockedOne = selected.length === 1 && !!edits.locked?.includes(primary);
  // While something is being dragged past the edge, the outline the sign will grow to.
  const need = drag.current?.moved && drag.current.mode !== 'pan' && drag.current.mode !== 'marquee' ? growthOf(doc) : null;
  const grownTo: Rect | null = need ? { x: -need.l, y: -need.t, w: built.w + need.l + need.r, h: built.h + need.t + need.b } : null;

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
    const p = toSign(e);
    const near = (v: number) => (snap ? Math.round(v / grid.minor) * grid.minor : v);
    const data = e.dataTransfer.getData(DRAG_TYPE);
    if (data) { e.preventDefault(); onDrop(data, near(p.x), near(p.y)); return; }
    const files = [...e.dataTransfer.files];
    if (files.length && onFiles) { e.preventDefault(); onFiles(files, near(p.x), near(p.y)); }
  };

  const cursor = space || drag.current?.mode === 'pan' ? 'grab' : hover?.text && selected.includes(hover.key) ? 'text' : hover ? 'move' : 'default';

  return (
    <div className="stage" ref={stage} onDragOver={(e) => { if (e.dataTransfer.types.includes(DRAG_TYPE) || e.dataTransfer.types.includes('Files')) e.preventDefault(); }} onDrop={drop}>
      <div className="board" style={{ ...ground, cursor }} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onPointerLeave={() => setHover(null)}
        onContextMenu={(e) => {
          e.preventDefault();
          const h = hit(e);
          if (h && !selected.includes(h.key)) onSelect(expand(doc, [h.key]));
          else if (!h) onSelect([]);
          onMenu(e.clientX, e.clientY);
        }}>
        <div className="paper" ref={paper} style={{ position: 'absolute', left: ox, top: oy, width: sw, height: sh }}>
          <div className="art" role="img" aria-label="Your sign" style={{ width: sw, height: sh }} dangerouslySetInnerHTML={{ __html: art }} />
        </div>
        {moved.map((m) => <i key={m.key} className={`ghost${home && selected.includes(m.key) ? ' on' : ''}`} style={px(m.b, pad)} />)}
        {hovered && <i className="hovbox" style={px(hovered, pad)} />}
        {guides.xs.map((x) => <i key={`x${x}`} className="guide v" style={{ left: ox + x * s, top: 0, height: bh }} />)}
        {guides.ys.map((y) => <i key={`y${y}`} className="guide h" style={{ top: oy + y * s, left: 0, width: bw }} />)}
        {sel && (
          <div className={`selbox${selected.length > 1 ? ' many' : ''}${lockedOne ? ' locked' : ''}`} style={{ ...px(sel, pad), transform: item?.rot ? `rotate(${item.rot}deg)` : undefined }}>
            {selected.length === 1 && !lockedOne && (['nw', 'ne', 'sw', 'se'] as const).map((c) => <span key={c} className={`handle ${c}`} data-grab={item ? 'size' : 'scale'} />)}
            {item && item.kind !== 'sign' && <><i className="knob-line" /><span className="knob" data-grab="turn" title="Drag to turn" /></>}
          </div>
        )}
        {grownTo && <i className="growbox" style={px(grownTo)} />}
        {marquee && <i className="marq" style={px(marquee)} />}
        {mark && <i key={caret} className="caret" style={mark} />}
        <p className="dim" style={{ top: oy + sh + 16 }}>{caption}</p>
        <textarea ref={area_} className="typing" aria-label={field?.label ?? 'Words on the sign'} tabIndex={-1} value={value} spellCheck={false}
          style={{ left: ox + (sel ? sel.x * s : 0), top: oy + (sel ? sel.y * s : 0) }}
          onChange={(e) => { if (!field) return; const v = e.target.value; setDraft(v); setCaret(e.target.selectionStart); change((d) => field.set(d, v), `type:${primary}:${field.label}`); }}
          onSelect={(e) => setCaret(e.currentTarget.selectionStart)}
          onBlur={() => { setTyping(null); setDraft(null); if (growthOf(doc)) change(growToFit, `type:${primary}`); }}
          onKeyDown={(e) => { if (e.key === 'Escape' || (e.key === 'Enter' && !field?.lines)) { e.preventDefault(); e.currentTarget.blur(); } }} />
      </div>
    </div>
  );
}

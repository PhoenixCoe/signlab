/** Picking up, moving, sizing and turning things on a free design. */
import { useRef, useState, type PointerEvent, type KeyboardEvent } from 'react';
import type { Handle } from '../engine/scene';

export interface CanvasEdit {
  selected: string;
  onSelect: (id: string) => void;
  onMove: (id: string, x: number, y: number) => void;
  /** Sizes are multiplied by these, measured from the size when the drag began. */
  onSize: (id: string, fx: number, fy: number, start: boolean) => void;
  onTurn: (id: string, degrees: number) => void;
  onRemove: (id: string) => void;
  onDuplicate: (id: string) => void;
}

interface Drag { id: string; mode: 'move' | 'size' | 'turn'; px: number; py: number; from: Handle; cx: number; cy: number; begun: boolean }

export function Canvas({ handles, w, h, width, edit, names }: { handles: Handle[]; w: number; h: number; width: number; edit: CanvasEdit; names: (id: string) => string }) {
  const drag = useRef<Drag | null>(null);
  const [guides, setGuides] = useState<{ x?: number; y?: number }>({});
  const unit = w / width; // design units per screen pixel
  const tidy = (v: number) => (w > 200 ? Math.round(v) : Math.round(v * 20) / 20);
  const pct = (v: number, of: number) => `${(100 * v) / of}%`;

  function down(e: PointerEvent<HTMLElement>, item: Handle, mode: Drag['mode']) {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    const box = e.currentTarget.closest('.canvas')!.getBoundingClientRect();
    drag.current = { id: item.id, mode, px: e.clientX, py: e.clientY, from: item, cx: box.left + item.x / unit, cy: box.top + item.y / unit, begun: false };
    edit.onSelect(item.id);
    (e.currentTarget.closest('[data-item]') as HTMLElement | null)?.focus({ preventScroll: true });
  }

  function move(e: PointerEvent) {
    const d = drag.current;
    if (!d) return;
    // A click that barely moves should not nudge the item.
    if (!d.begun && Math.hypot(e.clientX - d.px, e.clientY - d.py) < 3) return;
    const first = !d.begun;
    d.begun = true;
    const dx = (e.clientX - d.px) * unit, dy = (e.clientY - d.py) * unit;
    if (d.mode === 'move') {
      // Centres catch on the middle of the sign and on each other's centres.
      const near = 7 * unit;
      const others = handles.filter((o) => o.id !== d.id);
      const gx = [w / 2, ...others.map((o) => o.x)].find((v) => Math.abs(d.from.x + dx - v) < near);
      const gy = [h / 2, ...others.map((o) => o.y)].find((v) => Math.abs(d.from.y + dy - v) < near);
      setGuides({ x: gx, y: gy });
      edit.onMove(d.id, gx ?? tidy(d.from.x + dx), gy ?? tidy(d.from.y + dy));
    } else if (d.mode === 'size') {
      const r = (d.from.rot * Math.PI) / 180;
      const lx = dx * Math.cos(r) + dy * Math.sin(r), ly = -dx * Math.sin(r) + dy * Math.cos(r);
      let fx = Math.max(0.05, (d.from.w + 2 * lx) / d.from.w), fy = Math.max(0.05, (d.from.h + 2 * ly) / d.from.h);
      if (e.shiftKey) fx = fy = Math.max(fx, fy);
      edit.onSize(d.id, fx, fy, first);
    } else {
      let a = (Math.atan2(e.clientY - d.cy, e.clientX - d.cx) * 180) / Math.PI + 90;
      a = ((a + 540) % 360) - 180;
      const snap = Math.round(a / 45) * 45;
      edit.onTurn(d.id, Math.abs(a - snap) < 4 ? snap : Math.round(a));
    }
  }

  function up() { drag.current = null; setGuides({}); }

  function key(e: KeyboardEvent, item: Handle) {
    const step = (w > 200 ? 1 : 0.05) * (e.shiftKey ? 10 : 1);
    const by: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    if (by[e.key]) edit.onMove(item.id, +(item.x + by[e.key][0]).toFixed(2), +(item.y + by[e.key][1]).toFixed(2));
    else if (e.key === 'Delete' || e.key === 'Backspace') edit.onRemove(item.id);
    else if (e.key.toLowerCase() === 'd' && (e.metaKey || e.ctrlKey)) edit.onDuplicate(item.id);
    else if (e.key === 'Escape') edit.onSelect('');
    else return;
    e.preventDefault();
  }

  return (
    <div className="canvas" onPointerDown={() => edit.onSelect('')} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
      {handles.map((item) => (
        <div key={item.id} data-item={item.id} tabIndex={0} role="button" aria-label={`${names(item.id)}. Drag to move; arrow keys nudge.`} aria-pressed={edit.selected === item.id}
          className="handle" style={{ left: pct(item.x - item.w / 2, w), top: pct(item.y - item.h / 2, h), width: pct(item.w, w), height: pct(item.h, h), transform: `rotate(${item.rot}deg)` }}
          onPointerDown={(e) => down(e, item, 'move')} onFocus={() => edit.onSelect(item.id)} onKeyDown={(e) => key(e, item)}>
          {edit.selected === item.id && (
            <>
              <span className="grip size" title="Drag to resize; hold Shift to keep the shape" onPointerDown={(e) => down(e, item, 'size')} />
              <span className="grip turn" title="Drag to turn" onPointerDown={(e) => down(e, item, 'turn')} />
            </>
          )}
        </div>
      ))}
      {guides.x !== undefined && <i className="guide down" style={{ left: pct(guides.x, w) }} />}
      {guides.y !== undefined && <i className="guide across" style={{ top: pct(guides.y, h) }} />}
    </div>
  );
}

'use client';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';

export type MenuItem = '-' | { label: string; hint?: string; run: () => void; off?: boolean; danger?: boolean };

/** The menu that opens under a right click, kept on the screen and shut by a click anywhere else or Escape. */
export function Menu({ at, items, onClose }: { at: { x: number; y: number }; items: MenuItem[]; onClose: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState(at);
  useLayoutEffect(() => {
    const r = box.current!.getBoundingClientRect();
    setPos({ x: Math.max(6, Math.min(at.x, window.innerWidth - r.width - 6)), y: Math.max(6, Math.min(at.y, window.innerHeight - r.height - 6)) });
  }, [at]);
  useEffect(() => {
    const away = (e: Event) => { if (!box.current?.contains(e.target as Node)) onClose(); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } };
    window.addEventListener('pointerdown', away, true);
    window.addEventListener('keydown', key, true);
    window.addEventListener('blur', onClose);
    return () => { window.removeEventListener('pointerdown', away, true); window.removeEventListener('keydown', key, true); window.removeEventListener('blur', onClose); };
  }, [onClose]);
  return (
    <div className="ctx" ref={box} role="menu" style={{ left: pos.x, top: pos.y }}>
      {items.map((it, i) => it === '-' ? <hr key={i} /> : (
        <button key={it.label} type="button" role="menuitem" className={it.danger ? 'bad' : ''} disabled={it.off} onClick={() => { onClose(); it.run(); }}>
          <span>{it.label}</span>{it.hint && <kbd>{it.hint}</kbd>}
        </button>
      ))}
    </div>
  );
}

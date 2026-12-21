'use client';
import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { Icon } from './Icon';

type Options = readonly (readonly [string, string])[];
const SIGN_FACES = /^(transport-medium|transport-heavy|motorway|motorway-temporary|fhwa-[a-z]+)$/;
/** A lettering choice is shown in its own face. */
const face = (key: string, font: boolean): CSSProperties | undefined => (font && SIGN_FACES.test(key) ? { fontFamily: `"Sign ${key}"` } : undefined);

export function Select({ label, value, options, onChange, font = false, more }: { label: string; value: string; options: Options; onChange: (v: string) => void; font?: boolean; more?: { label: string; run: () => void } }) {
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState(0);
  const [place, setPlace] = useState<CSSProperties>({});
  const button = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const typed = useRef({ text: '', when: 0 });
  const id = useId();
  const all: Options = more ? [...options, ['\u0000more', more.label]] : options;
  const chosen = options.find(([v]) => v === value)?.[1] ?? value;

  const show = () => { setAt(Math.max(0, all.findIndex(([v]) => v === value))); setOpen(true); };
  const pick = (i: number) => {
    setOpen(false);
    button.current?.focus({ preventScroll: true });
    const v = all[i]?.[0];
    if (v === '\u0000more') more!.run();
    else if (v !== undefined && v !== value) onChange(v);
  };

  useLayoutEffect(() => {
    if (!open) return;
    const r = button.current!.getBoundingClientRect();
    const below = window.innerHeight - r.bottom - 12, above = r.top - 12;
    const up = below < 220 && above > below;
    const width = Math.max(r.width, 200);
    setPlace({ left: Math.max(8, Math.min(r.left, window.innerWidth - width - 12)), width, maxHeight: Math.min(320, up ? above : below), ...(up ? { bottom: window.innerHeight - r.top + 4 } : { top: r.bottom + 4 }) });
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const away = (e: Event) => { if (!list.current?.contains(e.target as Node) && !button.current?.contains(e.target as Node)) setOpen(false); };
    const close = () => setOpen(false);
    document.addEventListener('pointerdown', away, true);
    document.addEventListener('scroll', away, true);
    window.addEventListener('resize', close);
    return () => { document.removeEventListener('pointerdown', away, true); document.removeEventListener('scroll', away, true); window.removeEventListener('resize', close); };
  }, [open]);
  useEffect(() => { if (open) list.current?.children[at]?.scrollIntoView({ block: 'nearest' }); }, [open, at]);

  function key(e: KeyboardEvent) {
    if (!open) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter' || e.key === ' ') { e.preventDefault(); show(); }
      return;
    }
    e.stopPropagation();
    if (e.key === 'Escape') setOpen(false);
    else if (e.key === 'ArrowDown') setAt((i) => Math.min(all.length - 1, i + 1));
    else if (e.key === 'ArrowUp') setAt((i) => Math.max(0, i - 1));
    else if (e.key === 'Home') setAt(0);
    else if (e.key === 'End') setAt(all.length - 1);
    else if (e.key === 'Enter' || e.key === ' ') pick(at);
    else if (e.key === 'Tab') { setOpen(false); return; }
    else if (e.key.length === 1) {
      const now = Date.now();
      typed.current = { text: (now - typed.current.when < 700 ? typed.current.text : '') + e.key.toLowerCase(), when: now };
      const i = all.findIndex(([, l]) => l.toLowerCase().startsWith(typed.current.text));
      if (i >= 0) setAt(i);
    } else return;
    e.preventDefault();
  }

  return (
    <div className={`sel block${open ? ' open' : ''}`}>
      <button type="button" ref={button} className="sel-btn" role="combobox" aria-expanded={open} aria-controls={id} aria-label={`${label}: ${chosen}`}
        onClick={() => (open ? setOpen(false) : show())} onKeyDown={key}>
        <span className="sel-val" style={face(value, font)}>{chosen}</span>
        <span className="sel-chev"><Icon name="chev" size={15} /></span>
      </button>
      {open && (
        <ul className="sel-list pop" id={id} role="listbox" ref={list} style={place}>
          {all.map(([v, text], i) => (
            <li key={v} role="option" aria-selected={v === value} className={`sel-o${v === value ? ' on' : ''}${i === at ? ' at' : ''}`} onPointerEnter={() => setAt(i)} onClick={() => pick(i)}>
              <span className="sel-t"><span className="sel-n" style={face(v, font)}>{text}</span></span>
              {v === value && <span className="sel-tick"><Icon name="tick" size={14} /></span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

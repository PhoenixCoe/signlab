'use client';
import { useEffect, useState, type KeyboardEvent } from 'react';
import type { Doc } from '@/engine/model';
import type { Field } from '@/lib/fields';
import { Select } from '../Select';

export type Change = (fn: (d: Doc) => Doc, tag?: string) => void;

/** Words being typed. What is in the box stays as typed, even while the sign cannot take it yet. */
function Words({ f, change, tag }: { f: Extract<Field, { t: 'text' }>; change: Change; tag: string }) {
  const [draft, setDraft] = useState<string | null>(null);
  const value = draft ?? f.value;
  const props = {
    className: 'field', value, placeholder: f.hint, spellCheck: false, 'data-prop': f.prop,
    onBlur: () => setDraft(null),
    onChange: (e: { target: { value: string } }) => { const v = e.target.value; setDraft(v); change((d) => f.set(d, v), tag); },
  };
  return (
    <label className="lab">
      <span className="k">{f.label}</span>
      {f.lines ? <textarea {...props} rows={Math.max(1, value.split('\n').length)} /> : <input type="text" {...props} />}
    </label>
  );
}

const round = (v: number, step: number) => Math.round(v / step) * step;
const tidy = (v: number) => String(+v.toFixed(3));

function Number_({ f, change, tag }: { f: Extract<Field, { t: 'num' }>; change: Change; tag: string }) {
  const [draft, setDraft] = useState<string | null>(null);
  useEffect(() => setDraft(null), [f.value]);
  const step = f.step ?? (f.unit === 'in' ? 0.25 : 1);
  const clamp = (v: number) => Math.min(f.max ?? Infinity, Math.max(f.min ?? -Infinity, v));
  const commit = () => {
    const v = parseFloat(draft ?? '');
    if (draft !== null && Number.isFinite(v) && v !== f.value) change((d) => f.set(d, clamp(v)));
    setDraft(null);
  };
  const key = (e: KeyboardEvent) => {
    if (e.key === 'Enter') commit();
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
    e.preventDefault();
    const next = clamp(f.value + (e.key === 'ArrowUp' ? step : -step) * (e.shiftKey ? 10 : 1));
    setDraft(null);
    change((d) => f.set(d, +next.toFixed(4)), tag);
  };
  if (f.slider) {
    const max = f.max ?? 100, min = f.min ?? 0;
    return (
      <div className="sld">
        <div className="sld-top"><span className="sld-l">{f.label}</span><span className="sld-v">{tidy(f.value)} {f.unit}</span></div>
        <input type="range" className="sld-in" aria-label={f.label} min={min} max={max} step={step} value={f.value} style={{ ['--f' as string]: (f.value - min) / (max - min || 1) }}
          onChange={(e) => { const v = +e.target.value; change((d) => f.set(d, +round(v, step).toFixed(4)), tag); }} />
      </div>
    );
  }
  return (
    <label className="lab">
      <span className="k">{f.label}</span>
      <span className="unit">
        <input type="text" inputMode="decimal" className="field" value={draft ?? tidy(f.value)} onChange={(e) => setDraft(e.target.value)} onBlur={commit} onKeyDown={key} />
        {f.unit && <i>{f.unit}</i>}
      </span>
    </label>
  );
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
function toHsv(hex: string): [number, number, number] {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  const n = m ? parseInt(m[1], 16) : 0;
  const r = ((n >> 16) & 255) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  const h = d === 0 ? 0 : mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, mx === 0 ? 0 : d / mx, mx];
}
function toHex(h: number, s: number, v: number): string {
  const f = (n: number) => { const k = (n + h / 60) % 6; return v - v * s * Math.max(0, Math.min(k, 4 - k, 1)); };
  return `#${[f(5), f(3), f(1)].map((x) => Math.round(x * 255).toString(16).padStart(2, '0')).join('')}`.toUpperCase();
}

/** Ready colours first, then a picker for any other: a square for strength and brightness, a slider for the colour, and the code. */
function ColourField({ f, change, tag }: { f: Extract<Field, { t: 'colour' }>; change: Change; tag: string }) {
  return <ColourPicker label={f.label} value={f.value} options={f.options} onChange={(v, picking) => change((d) => f.set(d, v), picking ? `${tag}:pick` : undefined)} />;
}

/** The colour picker on its own, for any panel that is not editing a sign. */
export function ColourPicker({ label, value, options, onChange }: { label: string; value: string; options: readonly (readonly [string, string])[]; onChange: (hex: string, picking: boolean) => void }) {
  const f = { label, value, options };
  const [open, setOpen] = useState(false);
  const [hsv, setHsv] = useState<[number, number, number]>(() => toHsv(f.value));
  const [code, setCode] = useState<string | null>(null);
  const [hold, setHold] = useState(false);
  useEffect(() => { if (!hold) setHsv(toHsv(f.value)); }, [f.value, hold]);
  const listed = f.options.some(([v]) => v && v.toLowerCase() === f.value.toLowerCase());
  const apply = (h: [number, number, number]) => { setHsv(h); setCode(null); onChange(toHex(...h), true); };
  const at = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    apply([hsv[0], clamp01((e.clientX - r.left) / r.width), 1 - clamp01((e.clientY - r.top) / r.height)]);
  };
  const shown = toHex(...hsv);
  return (
    <div className="lab">
      <span className="k">{f.label}</span>
      <span className="swatches">
        {f.options.map(([v, name]) => (
          <button type="button" key={v || 'auto'} className={v ? '' : 'auto'} style={v ? { background: v } : undefined} title={name} aria-label={name} aria-pressed={f.value === v} onClick={() => onChange(v, false)}>{v ? '' : name}</button>
        ))}
        <button type="button" className="auto any" aria-expanded={open} aria-pressed={open || (!listed && !!f.value)} onClick={() => setOpen((v) => !v)}>Any colour</button>
      </span>
      {open && (
        <div className="picker">
          <div className="sv" role="slider" aria-label={`${f.label}: strength and brightness`} aria-valuetext={shown} tabIndex={0}
            style={{ ['--hue' as string]: toHex(hsv[0], 1, 1) }}
            onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); setHold(true); at(e); }}
            onPointerMove={(e) => { if (e.buttons) at(e); }} onPointerUp={() => setHold(false)}
            onKeyDown={(e) => {
              const k = e.shiftKey ? 0.1 : 0.02;
              const move: Record<string, [number, number]> = { ArrowLeft: [-k, 0], ArrowRight: [k, 0], ArrowUp: [0, k], ArrowDown: [0, -k] };
              const m = move[e.key]; if (!m) return; e.preventDefault();
              apply([hsv[0], clamp01(hsv[1] + m[0]), clamp01(hsv[2] + m[1])]);
            }}>
            <i style={{ left: `${hsv[1] * 100}%`, top: `${(1 - hsv[2]) * 100}%` }} />
          </div>
          <div className="sld hue"><div className="huebar" aria-hidden="true" />
            <input type="range" className="sld-in" aria-label={`${f.label}: colour`} min={0} max={359} step={1} value={Math.round(hsv[0])} style={{ ['--f' as string]: hsv[0] / 359 }}
              onChange={(e) => apply([+e.target.value, hsv[1] || 0.5, hsv[2] || 0.5])} />
          </div>
          <label className="lab codebox">
            <span className="k">Colour code</span>
            <input type="text" className="field" spellCheck={false} maxLength={7} value={code ?? shown}
              onChange={(e) => {
                const v = e.target.value.startsWith('#') ? e.target.value : `#${e.target.value}`;
                setCode(v);
                if (/^#[0-9a-f]{6}$/i.test(v)) { setHsv(toHsv(v)); onChange(v.toUpperCase(), true); }
              }} onBlur={() => setCode(null)} />
          </label>
        </div>
      )}
    </div>
  );
}

function One({ f, change, tag, onFont }: { f: Field; change: Change; tag: string; onFont: () => void }) {
  if (f.t === 'text') return <Words f={f} change={change} tag={tag} />;
  if (f.t === 'num') return <Number_ f={f} change={change} tag={tag} />;
  if (f.t === 'pick') {
    return (
      <div className="lab">
        <span className="k">{f.label}</span>
        <Select label={f.label} value={f.value} options={f.options} font={f.font} onChange={(v) => change((d) => f.set(d, v))} more={f.font ? { label: 'Upload a font…', run: onFont } : undefined} />
      </div>
    );
  }
  if (f.t === 'check') {
    return (
      <label className="swt">
        <span className="swt-l">{f.label}</span>
        <button type="button" role="switch" aria-checked={f.value} className="swt-b" onClick={() => change((d) => f.set(d, !f.value))}><i /></button>
      </label>
    );
  }
  if (f.t === 'colour') return <ColourField f={f} change={change} tag={tag} />;
  if (f.t === 'action') return <button type="button" className="btn small" onClick={() => change(f.run)}>{f.label}</button>;
  return <p className="hint">{f.label}</p>;
}

/** Across and Down sit side by side. */
export function Fields({ fields, change, scope, onFont }: { fields: Field[]; change: Change; scope: string; onFont: () => void }) {
  const out: React.ReactNode[] = [];
  for (let i = 0; i < fields.length; i++) {
    const f = fields[i], next = fields[i + 1];
    const one = (v: Field) => <One key={v.label} f={v} change={change} tag={`field:${scope}:${v.label}`} onFont={onFont} />;
    if (f.t === 'num' && f.label === 'Across' && next?.t === 'num') { out.push(<div className="two" key="at">{one(f)}{one(next)}</div>); i++; } else out.push(one(f));
  }
  return <>{out}</>;
}

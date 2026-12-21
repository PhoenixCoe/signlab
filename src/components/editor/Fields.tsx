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
  if (f.t === 'colour') {
    return (
      <div className="lab">
        <span className="k">{f.label}</span>
        <span className="swatches">
          {f.options.map(([v, name]) => (
            <button type="button" key={v || 'auto'} className={v ? '' : 'auto'} style={v ? { background: v } : undefined} title={name} aria-label={name} aria-pressed={f.value === v} onClick={() => change((d) => f.set(d, v))}>{v ? '' : name}</button>
          ))}
        </span>
      </div>
    );
  }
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

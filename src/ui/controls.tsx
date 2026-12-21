import { useId, type ReactNode } from 'react';

export function Row({ label, field, children }: { label: string; field?: string; children: (id: string) => ReactNode }) {
  const id = useId();
  return (
    <div className="row" data-field={field}>
      <label htmlFor={id}>{label}</label>
      {children(id)}
    </div>
  );
}

export function Text({ label, value, onChange, placeholder, field }: { label: string; value: string; onChange: (v: string) => void; placeholder?: string; field?: string }) {
  return <Row label={label} field={field}>{(id) => <input id={id} className="field" value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />}</Row>;
}

export function Area({ label, value, onChange, rows = 2, field }: { label: string; value: string; onChange: (v: string) => void; rows?: number; field?: string }) {
  return <Row label={label} field={field}>{(id) => <textarea id={id} className="field" rows={rows} dir="auto" value={value} onChange={(e) => onChange(e.target.value)} />}</Row>;
}

export function Num({ label, value, onChange, min, max, step = 1 }: { label: string; value: number; onChange: (v: number) => void; min: number; max: number; step?: number }) {
  return (
    <Row label={label}>
      {(id) => <input id={id} className="field" type="number" value={value} min={min} max={max} step={step}
        onChange={(e) => { const v = Number(e.target.value); if (Number.isFinite(v) && e.target.value !== '') onChange(Math.min(max, v)); }} />}
    </Row>
  );
}

export function Select<T extends string | number>({ label, value, options, onChange }: { label: string; value: T; options: readonly (readonly [T, string])[]; onChange: (v: T) => void }) {
  return (
    <Row label={label}>
      {(id) => (
        <select id={id} className="field" value={String(value)} onChange={(e) => onChange(options.find(([v]) => String(v) === e.target.value)![0])}>
          {options.map(([v, text]) => <option key={String(v)} value={String(v)}>{text}</option>)}
        </select>
      )}
    </Row>
  );
}

/** The alphabets a part may be given. Null under the strict lock, when nothing is offered. */
export type Letterings = readonly (readonly [string, string])[] | null;

export function Own({ value, onChange, fonts, label = 'Lettering' }: { value?: string; onChange: (v: string | undefined) => void; fonts: Letterings; label?: string }) {
  if (!fonts) return null;
  return <Select label={label} value={value ?? ''} options={[['', 'Standard'] as const, ...fonts]} onChange={(v) => onChange(v || undefined)} />;
}

export function Seg<T extends string>({ value, options, onChange, label, className = '' }: { value: T; options: readonly (readonly [T, string])[]; onChange: (v: T) => void; label: string; className?: string }) {
  return (
    <div className={`seg ${className}`} role="group" aria-label={label}>
      {options.map(([v, text]) => <button type="button" key={v} aria-pressed={v === value} onClick={() => onChange(v)}>{text}</button>)}
    </div>
  );
}

export function SegRow<T extends string>(props: { label: string; value: T; options: readonly (readonly [T, string])[]; onChange: (v: T) => void }) {
  return <div className="row"><span>{props.label}</span><Seg {...props} /></div>;
}

export function Check({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return <Row label={label}>{(id) => <input id={id} type="checkbox" className="check" checked={checked} onChange={(e) => onChange(e.target.checked)} />}</Row>;
}

export function Group({ title, onRemove, field, children }: { title: string; onRemove?: () => void; field?: string; children: ReactNode }) {
  return (
    <div className="group" data-field={field}>
      <h4>
        <span>{title}</span>
        {onRemove && <button type="button" className="link" onClick={onRemove}>Remove</button>}
      </h4>
      {children}
    </div>
  );
}

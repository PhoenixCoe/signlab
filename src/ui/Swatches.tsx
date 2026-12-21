import { useId } from 'react';
import { UK, US } from '../engine/colors';

/** The sign colours of both standards, then any colour at all. */
const COLOURS = [...new Map([...Object.values(UK), ...Object.values(US)].map((s) => [s.hex, s.name])).entries()];

export function Swatches({ label, value, onChange, none }: { label: string; value: string; onChange: (hex: string) => void; none?: boolean }) {
  const id = useId();
  return (
    <div className="row top">
      <span id={id}>{label}</span>
      <div className="swatches" role="group" aria-labelledby={id}>
        {none && <button type="button" className="none" title="None" aria-label="None" aria-pressed={!value} onClick={() => onChange('')} />}
        {COLOURS.map(([hex, name]) => <button type="button" key={hex} title={name} aria-label={name} aria-pressed={value === hex} style={{ background: hex }} onClick={() => onChange(hex)} />)}
        <input type="color" title="Any colour" aria-label={`${label}: any colour`} value={value || '#000000'} onChange={(e) => onChange(e.target.value.toUpperCase())} />
      </div>
    </div>
  );
}

import { useState } from 'react';
import { addFont, removeFont, type Role, type UserFont } from '../fontStore';
import { SHIPPED_FONTS } from '../engine/builtin';
import { Group, Row, Select } from './controls';

const ROLES: [Role, string][] = [['script', 'A font for any lettering'], ['transport-medium', 'Replace Transport Medium'], ['transport-heavy', 'Replace Transport Heavy'], ['motorway', 'Replace the Motorway numerals']];

export function Alphabets({ fonts, onChange }: { fonts: UserFont[]; onChange: (f: UserFont[]) => void }) {
  const [role, setRole] = useState<Role>('script');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function pick(file: File | undefined) {
    if (!file) return;
    setError('');
    setBusy(true);
    try {
      const font = await addFont(file, role);
      onChange([...fonts.filter((f) => f.key !== font.key), font]);
    } catch (e) {
      setError(`That file could not be read as a font. ${e instanceof Error ? e.message : ''}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <h3>Alphabets</h3>
      <p className="note">The official sign alphabets are built in. Fonts you add stay in this browser.</p>
      <details className="note">
        <summary>Built-in alphabets</summary>
        <ul>{Object.values(SHIPPED_FONTS).map((f) => <li key={f.label}><b>{f.label}.</b> {f.source}</li>)}</ul>
      </details>
      <Select label="Use as" value={role} options={ROLES} onChange={setRole} />
      <Row label="Font file">{(id) => <input id={id} type="file" accept=".ttf,.otf,.woff2" disabled={busy} onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ''; }} />}</Row>
      {error && <p className="alert" role="alert">{error}</p>}
      {fonts.map((f) => (
        <Group key={f.key} title={f.name} onRemove={() => { void removeFont(f); onChange(fonts.filter((v) => v.key !== f.key)); }}>
          <p className="note">
            {ROLES.find(([r]) => r === f.role)![1]}. Units per em {f.metrics.upem}; capitals {f.metrics.capHeight}, x-height {f.metrics.xHeight},
            ascender {f.metrics.ascender}, descender {f.metrics.descender}.
          </p>
        </Group>
      ))}
    </>
  );
}

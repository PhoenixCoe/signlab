import { useState } from 'react';
import { addFont, removeFont, type Role, type UserFont } from '../fontStore';
import { hasAtlas } from '../engine/fonts';
import { Group, Row, Select } from './controls';

const ROLES: [Role, string][] = [['transport-medium', 'Transport Medium'], ['motorway', 'Motorway numerals'], ['script', 'Another script or language']];

export function Alphabets({ fonts, onChange }: { fonts: UserFont[]; onChange: (f: UserFont[]) => void }) {
  const [role, setRole] = useState<Role>('transport-medium');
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
      <p className="note">
        {hasAtlas('transport-medium') ? 'Transport Medium is loaded.' : 'Transport Medium is not included.'}{' '}
        {hasAtlas('motorway') ? 'Motorway numerals are loaded.' : 'Motorway numerals are not included.'} Add your own files; they stay in this browser.
      </p>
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

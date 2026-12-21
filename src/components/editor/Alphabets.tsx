'use client';
import { useState } from 'react';
import { addFont, removeFont, type Role, type UserFont } from '@/fontStore';
import { SHIPPED_FONTS } from '@/engine/builtin';
import { Icon } from '../Icon';
import { Modal } from '../Modal';
import { Select } from '../Select';

const ROLES: [Role, string][] = [['script', 'A font for any lettering'], ['transport-medium', 'Replace Transport Medium'], ['transport-heavy', 'Replace Transport Heavy'], ['motorway', 'Replace the Motorway numerals']];

export function Alphabets({ fonts, onChange, onClose }: { fonts: UserFont[]; onChange: (f: UserFont[]) => void; onClose: () => void }) {
  const [role, setRole] = useState<Role>('script');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function pick(file: File | undefined) {
    if (!file) return;
    setError(''); setBusy(true);
    try {
      const font = await addFont(file, role);
      onChange([...fonts.filter((f) => f.key !== font.key), font]);
    } catch (e) {
      setError(`That file could not be read as a font. ${e instanceof Error ? e.message : ''}`);
    } finally { setBusy(false); }
  }

  return (
    <Modal title="Fonts" onClose={onClose}>
      <p className="note">The official sign alphabets are built in. Fonts you add stay in this browser.</p>
      <div className="lab"><span className="k">Use it as</span><Select label="Use it as" value={role} options={ROLES} onChange={(v) => setRole(v as Role)} /></div>
      <label className="btn">
        <Icon name="plus" size={15} /> {busy ? 'Reading' : 'Choose a font file'}
        <input type="file" hidden accept=".ttf,.otf,.woff2" disabled={busy} onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ''; }} />
      </label>
      {error && <p className="warnbox" role="alert">{error}</p>}
      {fonts.length > 0 && (
        <ul className="places">
          {fonts.map((f) => (
            <li key={f.key}>
              <span className="go"><b>{f.name}</b><span className="hint">{ROLES.find(([r]) => r === f.role)![1]}</span></span>
              <button type="button" className="bin" aria-label={`Remove ${f.name}`} title="Remove" onClick={() => { void removeFont(f); onChange(fonts.filter((v) => v.key !== f.key)); }}><Icon name="bin" size={15} /></button>
            </li>
          ))}
        </ul>
      )}
      <details className="note">
        <summary>Where the built-in alphabets come from</summary>
        <ul>{Object.values(SHIPPED_FONTS).map((f) => <li key={f.label}><b>{f.label}.</b> {f.source}</li>)}</ul>
      </details>
    </Modal>
  );
}

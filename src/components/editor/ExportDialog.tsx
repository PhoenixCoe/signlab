'use client';
import { useState } from 'react';
import type { Built } from '@/engine/layout';
import type { Doc } from '@/engine/model';
import { sceneToSvg, type Issue } from '@/engine/scene';
import { cleanName, defaultName, download, EXTENSION, specSheet, svgAtScale, UK_CMYK, type Format } from '@/export/files';
import { sceneToPdf } from '@/export/pdf';
import { loadPictures } from '@/export/pictures';
import { pixelSize, rasterise } from '@/export/raster';
import { DPIS, RECOMMENDED, recommendedScale, SCALES } from '@/export/recommended';
import { Modal } from '../Modal';
import { Select } from '../Select';
import { ColourPicker } from './Fields';

interface Settings {
  format: Format;
  /** 0 picks the recommended scale for this sign. */
  scale: number;
  /** A DPI value, 0 for a width in pixels, -1 for a typed DPI. */
  dpi: number;
  customDpi: number; width: number; quality: number; background: string; transparent: boolean; colour: 'rgb' | 'cmyk';
}
const START: Settings = { format: RECOMMENDED.format, scale: 0, dpi: RECOMMENDED.dpi, customDpi: 200, width: 4000, quality: RECOMMENDED.quality, background: '#FFFFFF', transparent: true, colour: 'rgb' };
const tag = (on: boolean) => (on ? ' (recommended)' : '');

function Num({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (v: number) => void }) {
  return (
    <label className="lab"><span className="k">{label}</span>
      <input type="number" className="field" min={min} max={max} value={value || ''} onChange={(e) => onChange(Math.min(max, Math.max(0, Number(e.target.value))))} onBlur={() => onChange(Math.max(min, value))} />
    </label>
  );
}

export function ExportDialog({ doc, built, issues, name: title, compliant, onClose }: { doc: Doc; built: Built; issues: Issue[]; name: string; compliant: boolean; onClose: () => void }) {
  const [s, setS] = useState(START);
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState('');
  const set = (c: Partial<Settings>) => { setS((v) => ({ ...v, ...c })); setError(''); setDone(''); };

  const failed = !compliant;
  const raster = s.format === 'png' || s.format === 'jpeg';
  const vector = s.format === 'svg' || s.format === 'pdf';
  const best = recommendedScale(built, s.format);
  const scale = s.scale || best;
  const wmm = (built.w * built.unitMm) / scale, hmm = (built.h * built.unitMm) / scale;
  const px = pixelSize(wmm, hmm, s.dpi === 0 ? { width: s.width } : { dpi: s.dpi === -1 ? s.customDpi : s.dpi });
  const auto = cleanName(title) !== 'sign' ? cleanName(title) : defaultName(doc, built, failed);
  const stem = cleanName(name || auto);
  const fileName = `${stem}.${EXTENSION[s.format]}`;
  const solid = s.format === 'jpeg' || (s.format === 'png' && !s.transparent);
  // A library drawing that cannot be taken apart is a picture inside the file, which PDF cannot hold.
  const noPdf = built.nodes.some((n) => JSON.stringify(n).includes('"k":"raw"'));

  async function save() {
    setError(''); setBusy(true);
    try {
      let blob: Blob;
      if (s.format === 'svg') blob = new Blob([svgAtScale(built, scale)], { type: 'image/svg+xml' });
      else if (s.format === 'pdf') blob = new Blob([sceneToPdf(built, scale, s.colour === 'cmyk' ? { mode: 'cmyk', cmyk: doc.country === 'uk' ? UK_CMYK : undefined } : { mode: 'rgb' }, stem, await loadPictures(built))], { type: 'application/pdf' });
      else if (s.format === 'json') blob = new Blob([JSON.stringify(specSheet(doc, built, issues, compliant), null, 2)], { type: 'application/json' });
      else {
        if (px.tooBig) throw new Error('That is larger than a browser can draw. Lower the DPI or choose a smaller print scale.');
        blob = await rasterise(sceneToSvg(built), px, s.format === 'png' ? 'image/png' : 'image/jpeg', solid ? s.background : null, s.quality / 100);
      }
      download(blob, fileName);
      setDone(`Saved ${fileName}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'The file could not be made.');
    } finally { setBusy(false); }
  }

  const pick = (label: string, value: string, options: [string, string][], change: (v: string) => void) =>
    <div className="lab"><span className="k">{label}</span><Select label={label} value={value} options={options} onChange={change} /></div>;

  return (
    <Modal title="Export" onClose={onClose}>
      <div className="preview" style={solid ? { background: s.background } : undefined}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(sceneToSvg(built, { physical: true }))}`} alt="Preview of the sign" />
      </div>
      <div className="two">
        {pick('Format', s.format, [['png', `PNG picture${tag(true)}`], ['jpeg', 'JPEG picture'], ['svg', 'SVG vector'], ...(noPdf ? [] : [['pdf', 'PDF vector'] as [string, string]]), ['json', 'JSON details']], (v) => set({ format: v as Format, scale: 0 }))}
        <label className="lab"><span className="k">File name</span><input type="text" className="field" value={name} placeholder={auto} onChange={(e) => { setName(e.target.value); setDone(''); }} /></label>
      </div>
      {s.format !== 'json' && (
        <div className="two">
          {pick('Print scale', String(s.scale), [['0', `Recommended (1:${best})`], ...SCALES.map((v) => [String(v), v === 1 ? '1:1, full size' : `1:${v}`] as [string, string])], (v) => set({ scale: Number(v) }))}
          {raster && pick('Resolution', String(s.dpi), [...DPIS.map((v) => [String(v), `${v} DPI${tag(v === RECOMMENDED.dpi)}`] as [string, string]), ['-1', 'Other DPI'], ['0', 'Width in pixels']], (v) => set({ dpi: Number(v) }))}
          {s.format === 'pdf' && pick('Colour', s.colour, [['rgb', `RGB${tag(true)}`], ['cmyk', 'CMYK for print']], (v) => set({ colour: v as 'rgb' | 'cmyk' }))}
        </div>
      )}
      {raster && s.dpi === -1 && <Num label="DPI" value={s.customDpi} min={1} max={2400} onChange={(customDpi) => set({ customDpi })} />}
      {raster && s.dpi === 0 && <Num label="Width in pixels" value={s.width} min={16} max={16384} onChange={(width) => set({ width })} />}
      {s.format === 'jpeg' && <Num label="Quality %" value={s.quality} min={10} max={100} onChange={(quality) => set({ quality })} />}
      {s.format === 'png' && (
        <label className="swt"><span className="swt-l">See-through background</span><button type="button" role="switch" aria-checked={s.transparent} className="swt-b" onClick={() => set({ transparent: !s.transparent })}><i /></button></label>
      )}
      {solid && <ColourPicker label="Background" value={s.background} options={[['#FFFFFF', 'White'], ['#000000', 'Black'], ['#CCCCCC', 'Light grey']]} onChange={(background) => set({ background })} />}
      <p className="note" aria-live="polite">
        {raster && `${px.w.toLocaleString('en-GB')} × ${px.h.toLocaleString('en-GB')} pixels at ${Math.round(px.dpi)} DPI. `}
        {(raster || vector) && `Prints ${Math.round(wmm)} × ${Math.round(hmm)} mm.`}
        {s.format === 'json' && 'Sizes, colours, lettering and rule check results.'}
      </p>
      {raster && px.tooBig && <p className="warnbox">Too large for a browser to draw. Lower the DPI or choose a smaller print scale.</p>}
      {failed && <p className="warnbox">This sign does not follow the rules. The rule check says what differs.</p>}
      {error && <p className="warnbox" role="alert">{error}</p>}
      {done && <p className="note" role="status">{done}</p>}
      <div className="acts">
        <button type="button" className="lnk" onClick={() => { setS(START); setName(''); setError(''); setDone(''); }}>Reset to recommended</button>
        <button type="button" className="btn primary" disabled={busy || (raster && px.tooBig)} onClick={() => void save()}>{busy ? 'Working' : 'Save file'}</button>
      </div>
    </Modal>
  );
}

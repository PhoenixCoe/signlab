import { useEffect, useRef, useState } from 'react';
import type { Built } from '../engine/layout';
import type { Doc } from '../engine/model';
import { sceneToSvg, type Issue } from '../engine/scene';
import { cleanName, defaultName, download, EXTENSION, specSheet, svgAtScale, UK_CMYK, type Format } from '../export/files';
import { sceneToPdf } from '../export/pdf';
import { pixelSize, rasterise } from '../export/raster';
import { DPIS, RECOMMENDED, recommendedScale, SCALES } from '../export/recommended';
import { svgUrl } from './Board';
import { Check, Num, Row, Select, Text } from './controls';

interface Settings {
  format: Format;
  /** 0 picks the recommended scale for this sign. */
  scale: number;
  /** A DPI value, or 0 for a width in pixels. */
  dpi: number;
  customDpi: number;
  width: number;
  quality: number;
  background: string;
  transparent: boolean;
  colour: 'rgb' | 'cmyk';
}

const START: Settings = {
  format: RECOMMENDED.format, scale: 0, dpi: RECOMMENDED.dpi, customDpi: 200, width: 4000,
  quality: RECOMMENDED.quality, background: '#FFFFFF', transparent: true, colour: 'rgb',
};

const tag = (on: boolean) => (on ? ' (recommended)' : '');

export function ExportDialog({ doc, built, issues, strict, onStrict, onClose }: {
  doc: Doc; built: Built; issues: Issue[]; strict: boolean; onStrict: (v: boolean) => void; onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [s, setS] = useState(START);
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState('');
  const set = (c: Partial<Settings>) => { setS((v) => ({ ...v, ...c })); setError(''); setDone(''); };

  useEffect(() => { if (!ref.current!.open) ref.current!.showModal(); }, []);

  const failed = issues.some((i) => i.level === 'fail');
  const blocked = strict && failed;
  const raster = s.format === 'png' || s.format === 'jpeg';
  const vector = s.format === 'svg' || s.format === 'pdf';
  const best = recommendedScale(built, s.format);
  const scale = s.scale || best;
  const wmm = (built.w * built.unitMm) / scale, hmm = (built.h * built.unitMm) / scale;
  const px = pixelSize(wmm, hmm, s.dpi === 0 ? { width: s.width } : { dpi: s.dpi === -1 ? s.customDpi : s.dpi });
  const auto = defaultName(doc, built, failed);
  const fileName = `${cleanName(name || auto)}.${EXTENSION[s.format]}`;
  const country = doc.country;

  async function save() {
    setError('');
    setBusy(true);
    try {
      let blob: Blob;
      if (s.format === 'svg') blob = new Blob([svgAtScale(built, scale)], { type: 'image/svg+xml' });
      else if (s.format === 'pdf') blob = new Blob([sceneToPdf(built, scale, s.colour === 'cmyk' ? { mode: 'cmyk', cmyk: country === 'uk' ? UK_CMYK : undefined } : { mode: 'rgb' }, cleanName(name || auto))], { type: 'application/pdf' });
      else if (s.format === 'json') blob = new Blob([JSON.stringify(specSheet(doc, built, issues, strict), null, 2)], { type: 'application/json' });
      else {
        if (px.tooBig) throw new Error('That is larger than a browser can draw. Lower the DPI or choose a smaller print scale.');
        const background = s.format === 'jpeg' || !s.transparent ? s.background : null;
        blob = await rasterise(sceneToSvg(built), px, s.format === 'png' ? 'image/png' : 'image/jpeg', background, s.quality / 100);
      }
      download(blob, fileName);
      setDone(`Saved ${fileName}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'The file could not be made.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <dialog ref={ref} onClose={onClose} aria-labelledby="export-title">
      <h2 id="export-title">Export</h2>
      <div className={`preview ${s.format === 'jpeg' || (s.format === 'png' && !s.transparent) ? 'solid' : ''}`}
        style={s.format === 'jpeg' || (s.format === 'png' && !s.transparent) ? { background: s.background } : undefined}>
        <img src={svgUrl(sceneToSvg(built, { physical: true }))} alt="Preview of the sign" />
      </div>

      <Select<Format> label="Format" value={s.format} onChange={(format) => set({ format, scale: 0 })}
        options={[['png', `PNG picture${tag(true)}`], ['jpeg', 'JPEG picture'], ['svg', 'SVG vector'], ['pdf', 'PDF vector'], ['json', 'JSON specification']]} />
      <Text label="File name" value={name} placeholder={auto} onChange={(v) => { setName(v); setDone(''); }} />

      {s.format !== 'json' && (
        <Select label="Print scale" value={s.scale} onChange={(v) => set({ scale: v })}
          options={[[0, `Recommended (1:${best})`] as const, ...SCALES.map((v) => [v, v === 1 ? '1:1, full size' : `1:${v}`] as const)]} />
      )}
      {raster && (
        <>
          <Select label="Resolution" value={s.dpi} onChange={(dpi) => set({ dpi })}
            options={[...DPIS.map((v) => [v, `${v} DPI${tag(v === RECOMMENDED.dpi)}`] as const), [-1, 'Other DPI'] as const, [0, 'Width in pixels'] as const]} />
          {s.dpi === -1 && <Num label="DPI" value={s.customDpi} min={1} max={2400} onChange={(customDpi) => set({ customDpi })} />}
          {s.dpi === 0 && <Num label="Width px" value={s.width} min={16} max={16384} onChange={(width) => set({ width })} />}
        </>
      )}
      {s.format === 'jpeg' && <Num label="Quality %" value={s.quality} min={10} max={100} onChange={(quality) => set({ quality })} />}
      {s.format === 'png' && <Check label="Transparent" checked={s.transparent} onChange={(transparent) => set({ transparent })} />}
      {(s.format === 'jpeg' || (s.format === 'png' && !s.transparent)) && (
        <Row label="Background">{(id) => <input id={id} type="color" className="field" value={s.background} onChange={(e) => set({ background: e.target.value })} />}</Row>
      )}
      {s.format === 'pdf' && (
        <Select<'rgb' | 'cmyk'> label="Colour" value={s.colour} onChange={(colour) => set({ colour })}
          options={[['rgb', `RGB${tag(true)}`], ['cmyk', 'CMYK for print']]} />
      )}

      <p className="note" aria-live="polite">
        {raster && `${px.w.toLocaleString('en-GB')} × ${px.h.toLocaleString('en-GB')} pixels at ${Math.round(px.dpi)} DPI. `}
        {(raster || vector) && `Prints ${Math.round(wmm)} × ${Math.round(hmm)} mm.`}
        {s.format === 'json' && 'Sizes, colours, alphabet and rule check results.'}
      </p>
      {raster && px.tooBig && <p className="alert">Too large for a browser to draw. Lower the DPI or choose a smaller print scale.</p>}
      {blocked && (
        <p className="alert">
          Strict lock is on and the rule check has failed, so this sign cannot be exported.{' '}
          <button type="button" className="link" onClick={() => onStrict(false)}>Switch to free edit</button>
        </p>
      )}
      {!strict && failed && <p className="alert">This sign fails the rule check. The file name says so.</p>}
      {error && <p className="alert" role="alert">{error}</p>}
      {done && <p className="note" role="status">{done}</p>}

      <div className="actions">
        <button type="button" className="link" onClick={() => { setS(START); setName(''); setError(''); setDone(''); }}>Reset to recommended</button>
        <button type="button" className="btn" onClick={() => ref.current!.close()}>Close</button>
        <button type="button" className="btn" disabled={busy || blocked || (raster && px.tooBig)} onClick={() => void save()}>{busy ? 'Working' : 'Save file'}</button>
      </div>
    </dialog>
  );
}

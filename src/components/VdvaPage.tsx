'use client';
import { useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import data from '@/data/vdva.json';
import { cleanName, download } from '@/export/files';
import { pixelSize, rasterise } from '@/export/raster';
import { Nav } from './Nav';
import { Select } from './Select';

/** The drawing's address carries its fingerprint, so a browser that kept an older copy fetches the new one. */
const svgUrl = (s: { n: string; sha: string }) => `/vdva/${s.n}.svg?v=${s.sha}`;

/** The long side of a downloaded picture, in pixels. */
const LONG_SIDE = 4096;
type Sign = (typeof data.signs)[number];

/** A name made of letters, digits, spaces and . _ - only, so no system changes it on saving. */
const fileName = (s: Sign) => cleanName(`${s.n} ${s.name}`).replace(/[^\p{L}\p{N} ._-]+/gu, '').replace(/\s+/g, ' ').trim();

/** The sign as an SVG (the drawing itself) or a PNG 4096 pixels along its long side, with nothing behind a sign that has no board. */
function Downloads({ s }: { s: Sign }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const file = fileName(s);
  async function png() {
    setBusy(true); setError('');
    try {
      const svg = await (await fetch(svgUrl(s))).text();
      const width = s.w >= s.h ? LONG_SIDE : Math.round((LONG_SIDE * s.w) / s.h);
      download(await rasterise(svg, pixelSize(s.w, s.h, { width }), 'image/png', null, 1), `${file}.png`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'The picture could not be made.');
    } finally { setBusy(false); }
  }
  return (
    <div className="vddl">
      <a className="btn small" href={svgUrl(s)} download={`${file}.svg`} aria-label={`Download ${s.name} as an SVG`}>Download SVG</a>
      <button type="button" className="btn small" disabled={busy} onClick={png} aria-label={`Download ${s.name} as a PNG`}>{busy ? 'Making the PNG' : 'Download PNG'}</button>
      {error && <span className="vderr" role="alert">{error}</span>}
    </div>
  );
}

/** When a sign last changed, in UK time so that every visitor reads the same thing. */
const stamp = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'Europe/London' });

const GROUPS = data.groups.map((g) => ({ ...g, signs: data.signs.filter((s) => s.group === g.id) }));
const range = (g: (typeof GROUPS)[number]) => (g.signs.length > 1 ? `${g.signs[0].n}–${g.signs[g.signs.length - 1].n}` : g.signs[0].n);

/** The Verduva signs, in the order a driver meets them: the picture, the name and when to use it. */
export default function VdvaPage() {
  const params = useSearchParams();
  const [want, setWant] = useState(() => params.get('g') ?? '');
  const at = GROUPS.find((g) => g.id === want) ?? GROUPS[0];

  useEffect(() => {
    document.title = 'Verduva signs · PMC SignLab';
    const p = new URLSearchParams();
    if (at !== GROUPS[0]) p.set('g', at.id);
    window.history.replaceState(window.history.state, '', `${window.location.pathname}${p.size ? `?${p}` : ''}`);
  }, [at]);

  return (
    <div className="pg full">
      <Nav active="" />
      <main className="lib">
        <aside className="libside vdside">
          <nav aria-label="Sign groups">
            {GROUPS.map((g) => (
              <button key={g.id} type="button" className={g === at ? 'on' : ''} aria-current={g === at ? 'true' : undefined} onClick={() => setWant(g.id)}>
                <span>{g.title}</span><small>{range(g)}</small>
              </button>
            ))}
          </nav>
          <div className="pick">
            <Select label="Sign group" value={at.id} options={GROUPS.map((g) => [g.id, `${g.title} (${range(g)})`] as const)} onChange={setWant} />
          </div>
        </aside>
        <article className="libmain vd">
          <h1>{at.title}</h1>
          <p className="vdabout">{at.about}</p>
          <ol className="vdlist">
            {at.signs.map((s) => (
              <li key={s.n} className="vdsign">
                <div className="vdpic"><img src={svgUrl(s)} alt={s.name} loading="lazy" decoding="async" /></div>
                <div className="vdtext">
                  <span className="vdnum">{s.n}</span>
                  <h2>{s.name}</h2>
                  <p><b>When to use</b>{s.when}</p>
                  <p className="vdsize">{s.w} × {s.h} mm · Version {s.v} · Updated <time dateTime={s.at}>{stamp.format(new Date(s.at))}</time></p>
                  <Downloads s={s} />
                </div>
              </li>
            ))}
          </ol>
        </article>
      </main>
    </div>
  );
}

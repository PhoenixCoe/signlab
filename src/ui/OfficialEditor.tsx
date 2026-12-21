import { useState } from 'react';
import { byCode, findSigns, OFFICIAL, officialFor, permittedPlates, PLATE_HEIGHTS, plateXh, signSize, type Official } from '../engine/official';
import { DEFAULT_OFFICIAL, type OfficialDoc, type UkDoc } from '../engine/model';
import { CIRCLE, CLASSES_11, CLASSES_15, CLASSES_3, comboLabel, EXTRA, WARNING, warningLabel } from '../engine/plates';
import { useArtwork } from './art';
import { svgUrl } from './Board';
import { Area, Check, Num, Own, Row, Seg, Select, Text, type Letterings } from './controls';

const entry = (s: Official): [string, string, string] => [s.id, 'uk', s.category];
const EXTRA_NAMES: Record<string, string> = { '511': 'Reduce speed now', '513.2': 'Advised maximum speed', '513.1A': 'Lorries overturning', '817.2': 'Escape lane' };

/** Everything that may change when a different sign is picked starts again. */
export const pickSign = (id: string): OfficialDoc => {
  const sign = officialFor({ ...DEFAULT_OFFICIAL, id });
  return { ...DEFAULT_OFFICIAL, id: sign.id, plate: -1 };
};

export function OfficialEditor({ doc, set, strict, setStrict, letterings }: { doc: UkDoc; set: (c: Partial<UkDoc>) => void; strict: boolean; setStrict: (v: boolean) => void; letterings: Letterings }) {
  const o = doc.official;
  const sign = officialFor(o);
  const change = (c: Partial<OfficialDoc>) => set({ official: { ...o, ...c } });
  const [query, setQuery] = useState('');
  const q = query.trim();
  const found = findSigns(OFFICIAL, q).slice(0, 40);
  const { svgOf } = useArtwork([entry(sign), ...found.map(entry)]);
  const thumb = (s: Official) => { const svg = svgOf(entry(s)); return svg ? <img src={svgUrl(svg)} alt="" /> : <span />; };

  const versions = OFFICIAL.filter((s) => s.group === sign.group);
  const size = signSize(sign, o).size;
  const round = sign.shape === 'circle';
  const option = WARNING[sign.group]?.[o.plate];
  const combos = CIRCLE[sign.group]?.plates ?? [];
  const set8 = o.circle.split(',').map(Number);
  const needs = (...p: number[]) => round && !!o.circle && p.some((v) => set8.includes(v));
  const classes = needs(3) ? CLASSES_3 : needs(11) ? CLASSES_11 : needs(15) ? CLASSES_15 : [];
  const hasPlate = round ? !!o.circle : !!option;
  const extras = (EXTRA[sign.group] ?? []).filter((c) => byCode(c === '513.1A' ? '513.1A' : c));

  return (
    <>
      <h3>Which sign</h3>
      <div className="pad">
        <input className="field" type="search" aria-label="Find a sign" placeholder="Search all signs: name or number" value={query} onChange={(e) => setQuery(e.target.value)} />
        {q && (
          <ul className="picks">
            {found.map((s) => (
              <li key={s.id}><button type="button" onClick={() => { change(pickSign(s.id)); setQuery(''); }}>{thumb(s)}<span><b>{s.code}</b> {s.name}</span></button></li>
            ))}
            {!found.length && <li className="note">No official sign matches.</li>}
          </ul>
        )}
        <div className="current">{thumb(sign)}<p><b>{sign.code}</b> {sign.name}</p></div>
        {versions.length > 1 && <Select label="Version" value={sign.id} options={versions.map((v) => [v.id, `${v.code} · ${v.name}`] as const)} onChange={(id) => change({ id })} />}
        {sign.shape && strict
          ? <Select label={round ? 'Diameter' : 'Height'} value={size} options={sign.sizes!.map((v) => [v, `${v} mm`] as const)} onChange={(v) => change({ size: v })} />
          : <Num label={sign.shape ? `${round ? 'Diameter' : 'Height'} mm` : 'Width mm'} value={size} min={50} max={20000} step={10} onChange={(v) => change({ size: v })} />}
        {!sign.shape && <p className="note">The size of this sign is not set here; it keeps its official proportions.</p>}
        <div className="row">
          <span>Rules</span>
          <Seg label="Rules" value={strict ? 'strict' : 'free'} onChange={(v) => setStrict(v === 'strict')} options={[['strict', 'Stick to them'], ['free', 'Free edit']]} />
        </div>
      </div>

      {(permittedPlates(sign) > 0 || extras.length > 0 || !strict) && <h3>Plate underneath</h3>}
      <div className="pad" data-field="official.plate">
        {round && combos.length > 0 && (
          <Select label="It says" value={o.circle} options={[['', 'No plate'] as const, ...combos.map((c) => [c.join(','), comboLabel(c)] as const)]} onChange={(circle) => change({ circle })} />
        )}
        {!round && WARNING[sign.group] && (
          <Select label="It says" value={o.plate} options={[[-1, 'No plate'] as const, ...WARNING[sign.group].map((w, i) => [i, warningLabel(w)] as const)]} onChange={(plate) => change({ plate, word: 0 })} />
        )}
        {!round && option && option.words.length > 1 && <Select label="Words" value={o.word} options={option.words.map((w, i) => [i, w] as const)} onChange={(word) => change({ word })} />}
        {!round && option?.safe && <Text label="Height" value={o.height} onChange={(height) => change({ height })} />}
        {((!round && option && option.distance !== 'no') || needs(4, 7, 10)) && (
          <Text label="Distance" value={o.distance} onChange={(distance) => change({ distance })} placeholder={option?.distance === 'optional' ? 'Leave empty for none' : '400 yds'} />
        )}
        {!round && option && option.arrow !== 'no' && (
          <Select label="Arrow" value={option.arrow === 'required' ? o.arrow || 'left' : o.arrow} onChange={(arrow) => change({ arrow })}
            options={[...(option.arrow === 'required' ? [] : [['', 'None'] as const]), ['left', 'Left'] as const, ['right', 'Right'] as const, ...(option.arrow === 'optional-or-both' ? [['both', 'Both ways'] as const] : [])]} />
        )}
        {needs(6, 7, 16) && <Select label={needs(16) ? 'Cargo' : 'Hazard'} value={o.ice} options={needs(16) ? [['ice', 'Explosives'], ['snow', 'Inflammables or explosives']] : [['ice', 'Ice'], ['snow', 'Snowdrifts']]} onChange={(ice) => change({ ice })} />}
        {needs(8, 13) && (
          <>
            <Text label="Days" value={o.days} onChange={(days) => change({ days })} placeholder="Leave empty for every day" />
            <Text label="Times" value={o.times} onChange={(times) => change({ times })} placeholder="8 am - 6 pm" />
          </>
        )}
        {classes.map((c) => <Check key={c} label={c} checked={o.classes.includes(c)} onChange={(on) => change({ classes: needs(11) ? [c] : on ? [...o.classes, c] : o.classes.filter((v) => v !== c) })} />)}
        {hasPlate && <Select label="Plate x-height" value={o.xh} options={[[0, `Match the sign (${plateXh(sign, { ...o, xh: 0 })} mm)`] as const, ...PLATE_HEIGHTS.map((v) => [v, `${v} mm`] as const)]} onChange={(xh) => change({ xh })} />}
        {extras.map((c) => {
          const picks = OFFICIAL.filter((s) => s.code === c || s.code.startsWith(`${c}V`));
          const on = o.extra.find((v) => picks.some((p) => p.code === v));
          return (
            <Row key={c} label={EXTRA_NAMES[c] ?? c}>
              {(id) => (
                <select id={id} className="field" value={on ?? ''} onChange={(e) => change({ extra: [...o.extra.filter((v) => !picks.some((p) => p.code === v)), ...(e.target.value ? [e.target.value] : [])] })}>
                  <option value="">Not shown</option>
                  {picks.map((p) => <option key={p.id} value={p.code}>{p.code}</option>)}
                </select>
              )}
            </Row>
          );
        })}
        {!strict && <Area label="Your own wording" rows={3} value={o.own} onChange={(own) => change({ own })} />}
        {hasPlate && <Own fonts={letterings} value={o.font} onChange={(font) => change({ font })} />}
      </div>
    </>
  );
}

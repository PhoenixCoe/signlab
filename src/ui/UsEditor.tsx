import type { FontId } from '../engine/fonts';
import { US } from '../engine/colors';
import type { ArrowDir, Interchange, ShieldKind, UsDoc } from '../engine/model';
import { SPEED_SIZES } from '../engine/us';
import { useContext } from 'react';
import { Area, Check, Group, Num, OpenGroup, Own, SegRow, Select, Text, type Letterings } from './controls';

const ARROWS: [ArrowDir, string][] = [['left', 'Left'], ['up-left', 'Up left'], ['up', 'Up'], ['up-right', 'Up right'], ['right', 'Right'], ['down', 'Down']];
const KINDS: [ShieldKind, string][] = [['interstate', 'Interstate'], ['us', 'US route'], ['state', 'State route']];
const CARDINALS: [string, string][] = [['', 'None'], ['NORTH', 'North'], ['SOUTH', 'South'], ['EAST', 'East'], ['WEST', 'West']];
const SERIES: [FontId, string][] = [['fhwa-em', 'E (modified)'], ['fhwa-e', 'E'], ['fhwa-f', 'F'], ['fhwa-d', 'D'], ['fhwa-c', 'C'], ['fhwa-b', 'B']];
const PALETTE = [['', 'As the standard'] as const, ...Object.values(US).map((s) => [s.hex, s.name] as const)];

export function UsEditor({ doc, set, strict, setStrict, letterings }: { doc: UsDoc; set: (c: Partial<UsDoc>) => void; strict: boolean; setStrict: (v: boolean) => void; letterings: Letterings }) {
  const { toggle } = useContext(OpenGroup);
  const loose = (key: string) => ({ fonts: letterings, value: doc.fonts?.[key], onChange: (v?: string) => set({ fonts: { ...doc.fonts, [key]: v ?? '' } }) });
  return (
    <>
      {doc.type === 'guide' && (
        <>
          <h3>Routes</h3>
          {doc.shields.map((s, i) => {
            const change = (c: Partial<typeof s>) => set({ shields: doc.shields.map((v, j) => (j === i ? { ...v, ...c } : v)) });
            return (
              <Group key={i} field={`shields.${i}`} first={!i} title={`Shield ${i + 1}`} summary={[KINDS.find(([v]) => v === s.kind)?.[1], s.number, s.dir.toLowerCase()].filter(Boolean).join(' ')} onRemove={() => set({ shields: doc.shields.filter((_, j) => j !== i) })}>
                <Text label="Number" value={s.number} onChange={(number) => change({ number: number.slice(0, 4) })} />
                <Select label="Kind" value={s.kind} options={KINDS} onChange={(kind) => change({ kind })} />
                <Select label="Direction" value={s.dir} options={CARDINALS} onChange={(dir) => change({ dir })} />
                <Own fonts={letterings} value={s.font} onChange={(font) => change({ font })} />
              </Group>
            );
          })}
          <button type="button" className="btn add" disabled={doc.shields.length >= 3} onClick={() => { set({ shields: [...doc.shields, { kind: 'us', number: '40', dir: 'WEST' }] }); toggle(`shields.${doc.shields.length}`); }}>Add shield</button>
          <h3>Legend</h3>
          <div className="pad">
            <Area field="dests" label="Places" rows={3} value={doc.dests} onChange={(dests) => set({ dests })} />
            <Own {...loose('dests')} />
            <div data-field="bottom">
              <Select<UsDoc['bottom']> label="Bottom" value={doc.bottom} onChange={(bottom) => set({ bottom })}
                options={[['distance', 'Distance'], ['arrow', 'Arrow'], ['exitonly', 'Exit only panel'], ['none', 'Nothing']]} />
              {doc.bottom === 'exitonly' && <Own {...loose('bottom')} />}
            </div>
            {doc.bottom === 'distance' && <Text field="distance" label="Distance" value={doc.distance} onChange={(distance) => set({ distance })} />}
            {doc.bottom === 'distance' && <Own {...loose('distance')} />}
            {doc.bottom === 'arrow' && <Select label="Arrow" value={doc.arrow} options={ARROWS} onChange={(arrow) => set({ arrow })} />}
            <div data-field="exit">
            <Check label="Exit plaque" checked={doc.exit.on} onChange={(on) => set({ exit: { ...doc.exit, on } })} />
            {doc.exit.on && (
              <>
                <Text label="Exit no." value={doc.exit.number} onChange={(number) => set({ exit: { ...doc.exit, number } })} />
                <SegRow label="Side" value={doc.exit.side} onChange={(side) => set({ exit: { ...doc.exit, side } })} options={[['right', 'Right'], ['left', 'Left']]} />
                <Own {...loose('exit')} />
              </>
            )}
            </div>
          </div>
        </>
      )}

      {doc.type === 'conventional' && (
        <>
          <h3>Destinations</h3>
          {doc.lines.map((l, i) => {
            const change = (c: Partial<typeof l>) => set({ lines: doc.lines.map((v, j) => (j === i ? { ...v, ...c } : v)) });
            return (
              <Group key={i} field={`lines.${i}`} first={!i} title={`Line ${i + 1}`} summary={[l.name, l.distance].filter(Boolean).join(' · ')} onRemove={() => set({ lines: doc.lines.filter((_, j) => j !== i) })}>
                <Text label="Name" value={l.name} onChange={(name) => change({ name })} />
                <Text label="Miles" value={l.distance} onChange={(distance) => change({ distance })} />
                <Select label="Arrow" value={l.arrow} options={[['left', 'Left'], ['up', 'Ahead'], ['right', 'Right']]} onChange={(arrow) => change({ arrow })} />
                <Own fonts={letterings} value={l.font} onChange={(font) => change({ font })} />
              </Group>
            );
          })}
          <button type="button" className="btn add" disabled={doc.lines.length >= 3} onClick={() => { set({ lines: [...doc.lines, { name: 'Town', distance: '3', arrow: 'up' }] }); toggle(`lines.${doc.lines.length}`); }}>Add line</button>
        </>
      )}

      {doc.type === 'street' && (
        <>
          <h3>Street</h3>
          <div className="pad" data-field="street">
            <Text label="Name" value={doc.street.name} onChange={(name) => set({ street: { ...doc.street, name } })} />
            <Text label="Suffix" value={doc.street.suffix} onChange={(suffix) => set({ street: { ...doc.street, suffix } })} />
            <Text label="Block" value={doc.street.block} onChange={(block) => set({ street: { ...doc.street, block } })} />
            <Own {...loose('street')} />
          </div>
        </>
      )}

      {doc.type === 'marker' && (
        <>
          <h3>Marker</h3>
          <div className="pad" data-field="marker">
            <Select label="Kind" value={doc.marker.kind} options={KINDS} onChange={(kind) => set({ marker: { ...doc.marker, kind } })} />
            <Text label="Number" value={doc.marker.number} onChange={(number) => set({ marker: { ...doc.marker, number: number.slice(0, 4) } })} />
            <Select label="Direction" value={doc.marker.dir} options={CARDINALS} onChange={(dir) => set({ marker: { ...doc.marker, dir } })} />
            <Select<ArrowDir | 'none'> label="Arrow" value={doc.marker.arrow} options={[['none', 'None'], ...ARROWS]} onChange={(arrow) => set({ marker: { ...doc.marker, arrow } })} />
            <Own {...loose('marker')} />
          </div>
        </>
      )}

      {doc.type === 'speed' && (
        <>
          <h3>Speed limit</h3>
          <div className="pad" data-field="speed">
            <Text label="Limit" value={doc.speed.value} onChange={(value) => set({ speed: { ...doc.speed, value: value.replace(/\D/g, '').slice(0, 3) } })} />
            <Select label="Size" value={doc.speed.size} onChange={(size) => set({ speed: { ...doc.speed, size } })}
              options={Object.entries(SPEED_SIZES).map(([k, v]) => [k, `${k.replace('x', ' × ')} in: ${v}`] as const)} />
            <Own {...loose('speed')} />
          </div>
        </>
      )}

      {(doc.type === 'regulatory' || doc.type === 'warning') && (
        <>
          <h3>Message</h3>
          <div className="pad" data-field="word">
            <Area label="Words" rows={4} value={doc.word.text} onChange={(text) => set({ word: { ...doc.word, text } })} />
            <Select label="Size" value={doc.word.size} options={[24, 30, 36, 48].map((v) => [v, `${v} in`] as const)} onChange={(size) => set({ word: { ...doc.word, size } })} />
            <Own {...loose('word')} />
          </div>
        </>
      )}

      <h3>Sign settings</h3>
      <div className="pad">
        {doc.type === 'guide' && (
          <>
            <SegRow label="Road" value={doc.roadClass} onChange={(roadClass) => set({ roadClass })} options={[['freeway', 'Freeway'], ['expressway', 'Expwy']]} />
            <Select<Interchange> label="Junction" value={doc.interchange} onChange={(interchange) => set({ interchange })}
              options={[['majorA', 'Major, category A'], ['majorB', 'Major, category B'], ['intermediate', 'Intermediate'], ['minor', 'Minor'], ['overhead', 'Overhead']]} />
            <Select label="Alphabet" value={doc.series} options={SERIES} onChange={(series) => set({ series })} />
          </>
        )}
        <SegRow label="Lock" value={strict ? 'strict' : 'free'} onChange={(v) => setStrict(v === 'strict')} options={[['strict', 'Strict'], ['free', 'Free edit']]} />
        {strict && <p className="note">Free edit also gives each part its own choice of lettering.</p>}
      </div>

      {!strict && doc.type !== 'custom' && (
        <>
          <h3>Free edit</h3>
          <div className="pad">
            <Select label="Background" value={doc.override.bg ?? ''} options={PALETTE} onChange={(v) => set({ override: { ...doc.override, bg: v || undefined } })} />
            <Select label="Lettering" value={doc.override.fg ?? ''} options={PALETTE} onChange={(v) => set({ override: { ...doc.override, fg: v || undefined } })} />
            <Num label="Capitals in" value={doc.override.capHeight ?? 0} min={0} max={48} step={0.5} onChange={(v) => set({ override: { ...doc.override, capHeight: v > 0 ? v : undefined } })} />
            <p className="note">0 keeps the standard height. Changes show as violations in the rule check.</p>
          </div>
        </>
      )}
    </>
  );
}

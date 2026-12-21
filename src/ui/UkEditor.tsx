import { UK, UK_SCHEMES, type UkStatus } from '../engine/colors';
import { arm, type Arm, type Lang, type UkDoc } from '../engine/model';
import { X_HEIGHTS, xHeightFor } from '../lint/audit';
import { Area, Check, Group, Num, Seg, SegRow, Select, Text } from './controls';

const ROADS = (Object.keys(UK_SCHEMES) as UkStatus[]).map((k) => [k, UK_SCHEMES[k].label] as const);
const PALETTE = [['', 'As the standard'] as const, ...Object.values(UK).map((s) => [s.hex, s.name] as const)];

export interface EditorProps {
  doc: UkDoc;
  set: (change: Partial<UkDoc>) => void;
  strict: boolean;
  setStrict: (v: boolean) => void;
  fontOptions: readonly (readonly [string, string])[];
}

export function UkEditor({ doc, set, strict, setStrict, fontOptions }: EditorProps) {
  const bilingual = doc.lang !== 'en';
  const altLabel = doc.lang === 'cy' ? 'Welsh' : doc.lang === 'gd' ? 'Gaelic' : doc.second.label || 'Second';

  /** The fields one destination needs. */
  const armFields = (a: Arm, change: (c: Partial<Arm>) => void, many = false) => (
    <>
      {many ? <Area label="Names" value={a.names} onChange={(names) => change({ names })} />
        : <Text label="Name" value={a.names} onChange={(names) => change({ names })} />}
      {bilingual && (many ? <Area label={altLabel} value={a.alt} onChange={(alt) => change({ alt })} />
        : <Text label={altLabel} value={a.alt} onChange={(alt) => change({ alt })} />)}
      <Text label="Route" value={a.route} onChange={(route) => change({ route })} placeholder="A470" />
      <Select label="Road" value={a.status} options={ROADS} onChange={(status) => change({ status })} />
      <Check label="In brackets" checked={a.bracket} onChange={(bracket) => change({ bracket })} />
    </>
  );

  const list = <T extends Arm>(items: T[], i: number, c: Partial<NoInfer<T>>): T[] => items.map((v, j) => (j === i ? { ...v, ...c } : v));

  return (
    <>
      <h3>Sign</h3>
      <div className="pad">
        {doc.type !== 'motorway' && doc.type !== 'custom' && <Select label="Road" value={doc.status} options={ROADS} onChange={(status) => set({ status })} />}
        <Select label="x-height" value={doc.xh} onChange={(xh) => set({ xh })}
          options={[[0, `Recommended (${xHeightFor(doc)?.want ?? 100} mm)`] as const, ...X_HEIGHTS.map((v) => [v, `${v} mm`] as const)]} />
        <Num label="Speed mph" value={doc.speed} min={20} max={70} step={5} onChange={(speed) => set({ speed })} />
        <div className="row">
          <span>Language</span>
          <Seg<Lang> label="Language" value={doc.lang} onChange={(lang) => set({ lang })}
            options={[['en', 'Eng'], ['cy', 'Welsh'], ['gd', 'Gaelic'], ['other', 'Other']]} />
        </div>
        <SegRow label="Lock" value={strict ? 'strict' : 'free'} onChange={(v) => setStrict(v === 'strict')}
          options={[['strict', 'Strict'], ['free', 'Free edit']]} />
      </div>

      {doc.lang === 'other' && (
        <>
          <h3>Your language</h3>
          <div className="pad">
            <Text label="Name" value={doc.second.label} onChange={(label) => set({ second: { ...doc.second, label } })} />
            <SegRow label="Goes" value={doc.second.order} onChange={(order) => set({ second: { ...doc.second, order } })}
              options={[['above', 'On top'], ['below', 'Below']]} />
            <SegRow label="Set like" value={doc.second.style} onChange={(style) => set({ second: { ...doc.second, style } })}
              options={[['welsh', 'Welsh'], ['gaelic', 'Gaelic']]} />
            <Select label="Colour" value={doc.second.colour} options={[['', 'Automatic'] as const, ...Object.values(UK).map((s) => [s.hex, s.name] as const)]}
              onChange={(colour) => set({ second: { ...doc.second, colour } })} />
            <Select label="Lettering" value={doc.second.font} options={[['', 'Same as the sign'] as const, ...fontOptions]}
              onChange={(font) => set({ second: { ...doc.second, font } })} />
            <p className="note">TSRGD only provides for Welsh and Gaelic. Other languages borrow their spacing.</p>
          </div>
        </>
      )}

      {doc.type === 'roundabout' && (
        <>
          <h3>Exits</h3>
          <Select label="From a" value={doc.approach} options={ROADS} onChange={(approach) => set({ approach })} />
          <SegRow label="Sides" value={doc.sideLegend} onChange={(sideLegend) => set({ sideLegend })} options={[['below', 'Below'], ['above', 'Above']]} />
          {doc.exits.map((x, i) => (
            <Group key={i} title={`Exit ${i + 1}`} onRemove={() => set({ exits: doc.exits.filter((_, j) => j !== i) })}>
              <Num label="Angle °" value={x.bearing} min={-135} max={135} step={5} onChange={(bearing) => set({ exits: list(doc.exits, i, { bearing }) })} />
              {armFields(x, (c) => set({ exits: list(doc.exits, i, c) }))}
            </Group>
          ))}
          <p className="note">0° is straight ahead, −90° left, 90° right.</p>
          <button type="button" className="btn add" disabled={doc.exits.length >= 5} onClick={() => set({ exits: [...doc.exits, { ...arm('Town', 'B4301', 'nonprimary'), bearing: 45 }] })}>Add exit</button>
        </>
      )}

      {doc.type === 'junction' && (
        <>
          <h3>Junction</h3>
          <Select label="From a" value={doc.approach} options={ROADS} onChange={(approach) => set({ approach })} />
          <SegRow label="Sides" value={doc.sideLegend} onChange={(sideLegend) => set({ sideLegend })} options={[['below', 'Below'], ['above', 'Above']]} />
          {(['left', 'ahead', 'right'] as const).map((k) => (
            <Group key={k} title={k}>
              {armFields(doc.junction[k], (c) => set({ junction: { ...doc.junction, [k]: { ...doc.junction[k], ...c } } }))}
            </Group>
          ))}
        </>
      )}

      {doc.type === 'stack' && (
        <>
          <h3>Directions</h3>
          <Area label="Junction" value={doc.junctionName} onChange={(junctionName) => set({ junctionName })} />
          {doc.rows.map((r, i) => (
            <Group key={i} title={`Direction ${i + 1}`} onRemove={() => set({ rows: doc.rows.filter((_, j) => j !== i) })}>
              <Select label="Arrow" value={r.angle} onChange={(angle) => set({ rows: list(doc.rows, i, { angle }) })}
                options={[[0, 'Ahead'], [-90, 'Left'], [90, 'Right'], [-45, 'Half left'], [45, 'Half right']]} />
              {armFields(r, (c) => set({ rows: list(doc.rows, i, c) }))}
            </Group>
          ))}
          <button type="button" className="btn add" disabled={doc.rows.length >= 3} onClick={() => set({ rows: [...doc.rows, { ...arm('Town', 'A40'), angle: 0 }] })}>Add direction</button>
        </>
      )}

      {doc.type === 'flag' && (
        <>
          <h3>Destination</h3>
          <SegRow label="Points" value={doc.flag.dir} onChange={(dir) => set({ flag: { ...doc.flag, dir } })} options={[['left', 'Left'], ['right', 'Right']]} />
          <Text label="Distance" value={doc.flag.distance} placeholder="½ m" onChange={(distance) => set({ flag: { ...doc.flag, distance } })} />
          {armFields(doc.flag, (c) => set({ flag: { ...doc.flag, ...c } }), true)}
        </>
      )}

      {doc.type === 'confirm' && (
        <>
          <h3>Distances</h3>
          <Text label="This road" value={doc.confirm.route} onChange={(route) => set({ confirm: { ...doc.confirm, route } })} />
          {doc.confirm.dests.map((d, i) => {
            const change = (c: Partial<typeof d>) => set({ confirm: { ...doc.confirm, dests: doc.confirm.dests.map((v, j) => (j === i ? { ...v, ...c } : v)) } });
            return (
              <Group key={i} title={`Place ${i + 1}`} onRemove={() => set({ confirm: { ...doc.confirm, dests: doc.confirm.dests.filter((_, j) => j !== i) } })}>
                <Text label="Name" value={d.name} onChange={(name) => change({ name })} />
                {bilingual && <Text label={altLabel} value={d.alt} onChange={(alt) => change({ alt })} />}
                <Text label="Miles" value={d.miles} onChange={(miles) => change({ miles })} />
              </Group>
            );
          })}
          <button type="button" className="btn add" onClick={() => set({ confirm: { ...doc.confirm, dests: [...doc.confirm.dests, { name: 'Town', alt: '', miles: '5' }] } })}>Add place</button>
        </>
      )}

      {doc.type === 'motorway' && (
        <>
          <h3>Junction</h3>
          <Text label="Number" value={doc.motorway.junction} onChange={(junction) => set({ motorway: { ...doc.motorway, junction } })} />
          <Text label="Miles" value={doc.motorway.distance} onChange={(distance) => set({ motorway: { ...doc.motorway, distance } })} />
          <SegRow label="Exit side" value={doc.motorway.arrow} onChange={(arrow) => set({ motorway: { ...doc.motorway, arrow } })} options={[['left', 'Left'], ['right', 'Right']]} />
          <Group title="Leads to">
            <Area label="Names" value={doc.motorway.arm.names} onChange={(names) => set({ motorway: { ...doc.motorway, arm: { ...doc.motorway.arm, names } } })} />
            {bilingual && <Area label={altLabel} value={doc.motorway.arm.alt} onChange={(alt) => set({ motorway: { ...doc.motorway, arm: { ...doc.motorway.arm, alt } } })} />}
            <Text label="Route" value={doc.motorway.arm.route} onChange={(route) => set({ motorway: { ...doc.motorway, arm: { ...doc.motorway.arm, route } } })} />
            <Check label="In brackets" checked={doc.motorway.arm.bracket} onChange={(bracket) => set({ motorway: { ...doc.motorway, arm: { ...doc.motorway.arm, bracket } } })} />
          </Group>
        </>
      )}

      {doc.type === 'plate' && (
        <>
          <h3>Message</h3>
          <Area label="Text" rows={4} value={doc.plate.lines} onChange={(lines) => set({ plate: { ...doc.plate, lines } })} />
          {bilingual && <Area label={altLabel} rows={4} value={doc.plate.alt} onChange={(alt) => set({ plate: { ...doc.plate, alt } })} />}
          <p className="note">A blank line starts a second message.</p>
        </>
      )}

      {!strict && doc.type !== 'custom' && (
        <>
          <h3>Free edit</h3>
          <div className="pad">
            <Select label="Background" value={doc.override.bg ?? ''} options={PALETTE} onChange={(v) => set({ override: { ...doc.override, bg: v || undefined } })} />
            <Select label="Lettering" value={doc.override.fg ?? ''} options={PALETTE} onChange={(v) => set({ override: { ...doc.override, fg: v || undefined } })} />
            <Select label="Border" value={doc.override.border ?? ''} options={PALETTE} onChange={(v) => set({ override: { ...doc.override, border: v || undefined } })} />
            <Select label="Alphabet" value={doc.override.font ?? ''} onChange={(v) => set({ override: { ...doc.override, font: v || undefined } })}
              options={[['', 'As the standard'], ['transport-medium', 'Transport Medium'], ['transport-heavy', 'Transport Heavy']]} />
            <Num label="Border sw" value={doc.override.borderSw ?? 1.5} min={0} max={6} step={0.5} onChange={(borderSw) => set({ override: { ...doc.override, borderSw } })} />
            <Num label="Word space" value={doc.override.wordSw ?? 2.5} min={0} max={8} step={0.5} onChange={(wordSw) => set({ override: { ...doc.override, wordSw } })} />
            <p className="note">Anything changed here shows as a violation in the rule check.</p>
          </div>
        </>
      )}
    </>
  );
}

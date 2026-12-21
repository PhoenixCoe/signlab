import { UK, UK_SCHEMES, type UkStatus } from '../engine/colors';
import { RULES, armStatuses, permit, roadLabel, signStatuses } from '../engine/backgrounds';
import { arm, roadOf, type Arm, type LaneDoc, type LaneGroup, type Lang, type UkDoc } from '../engine/model';
import { LANE_DISTANCES } from '../engine/uk-lanes';
import { X_HEIGHTS, xHeightFor } from '../lint/audit';
import { useContext, type ReactNode } from 'react';
import { Area, Check, Group, Num, OpenGroup, Own, Seg, SegRow, Select, Text, type Letterings } from './controls';

const options = (list: UkStatus[]) => list.map((k) => [k, roadLabel(k)] as const);
const ALL = options(Object.keys(UK_SCHEMES) as UkStatus[]);
/** The road you are on, which sets the width of the approach arm. */
const APPROACH = options(['motorway', 'primary', 'nonprimary', 'local']);
/** On a goods route sign the road class only changes the patch behind the number. */
const GOODS_NUMBER = [['goods', 'Non-primary number'], ['motorway', 'Motorway number'], ['primary', 'Primary route number']] as const;
const PALETTE = [['', 'As the standard'] as const, ...Object.values(UK).map((s) => [s.hex, s.name] as const)];

export interface EditorProps {
  doc: UkDoc;
  set: (change: Partial<UkDoc>) => void;
  strict: boolean;
  setStrict: (v: boolean) => void;
  fontOptions: readonly (readonly [string, string])[];
  letterings: Letterings;
}

/** A direction in one line, for its folded heading. */
const says = (a: { names: string; route: string }) => [a.names, a.route].filter(Boolean).join(' · ');

export function UkEditor({ doc, set, strict, setStrict, fontOptions, letterings }: EditorProps) {
  /** Lettering for parts that do not belong to a direction of their own. */
  const loose = (key: string) => ({ fonts: letterings, value: doc.fonts?.[key], onChange: (v?: string) => set({ fonts: { ...doc.fonts, [key]: v ?? '' } }) });
  const bilingual = doc.lang !== 'en';
  const { toggle } = useContext(OpenGroup);
  // What the drawing actually uses once the strict lock has had its say.
  const used = strict ? permit(doc) : doc;
  const status: UkStatus = roadOf(used);
  const rule = RULES[status];
  const heights = X_HEIGHTS.filter((v) => !strict || (v >= rule.xh[0] && v <= rule.xh[1]));
  const walking = rule.xh[1] <= 60;

  /** Directions that followed the old background follow the new one. */
  const setRoad = (next: UkStatus) => {
    const follow = <T extends Arm>(a: T): T => (a.status === doc.status ? { ...a, status: next } : a);
    const { ahead, left, right } = doc.junction;
    set({
      status: next, rows: doc.rows.map(follow), exits: doc.exits.map(follow), flag: follow(doc.flag),
      junction: { ahead: follow(ahead), left: follow(left), right: follow(right) },
    });
  };
  const L = doc.lanes, split = L.layout === 'split';
  const lane = (c: Partial<LaneDoc>) => set({ lanes: { ...L, ...c } });
  /** Destinations that were on the sign's old road move with it. */
  const setLaneRoad = (road: UkStatus) => {
    const follow = (g: LaneGroup): LaneGroup => (g.status === L.road ? { ...g, status: road } : g);
    lane({ road, exit: follow(L.exit), ahead: follow(L.ahead) });
  };
  const altLabel = doc.lang === 'cy' ? 'Welsh' : doc.lang === 'gd' ? 'Gaelic' : doc.second.label || 'Second';

  /** The fields one destination needs. */
  const armFields = (a: Arm, change: (c: Partial<Arm>) => void, many = false, arrow?: ReactNode) => {
    const own: UkStatus = strict && !armStatuses(status).includes(a.status) ? status : a.status;
    const roads = !strict ? ALL : status === 'goods' ? GOODS_NUMBER : options(armStatuses(status));
    const numbered = !strict || RULES[own].routes;
    const cycle = own === 'cycle';
    return (
    <>
      {many ? <Area label="Names" value={a.names} onChange={(names) => change({ names })} />
        : <Text label="Name" value={a.names} onChange={(names) => change({ names })} />}
      {bilingual && (many ? <Area label={altLabel} value={a.alt} onChange={(alt) => change({ alt })} />
        : <Text label={altLabel} value={a.alt} onChange={(alt) => change({ alt })} />)}
      {numbered && <Text label={cycle ? 'Cycle route no.' : 'Route'} value={a.route} onChange={(route) => change({ route })} placeholder={cycle ? '4' : 'A470'} />}
      {arrow}
      {roads.length > 1 && <Select label={status === 'goods' && strict ? 'Number' : 'Road'} value={own} options={roads} onChange={(v) => change({ status: v })} />}
      {numbered && cycle && <SegRow label="Network" value={a.network ?? 'national'} onChange={(network) => change({ network })} options={[['national', 'National'], ['regional', 'Regional']]} />}
      {numbered && <Check label="In brackets" checked={a.bracket} onChange={(bracket) => change({ bracket })} />}
      <Own fonts={letterings} value={a.font} onChange={(font) => change({ font })} />
    </>
    );
  };

  const laneGroup = (key: 'exit' | 'ahead', title: string, most: number) => {
    const g = L[key];
    const change = (c: Partial<LaneGroup>) => lane({ [key]: { ...g, ...c } });
    return (
      <Group field={`lanes.${key}`} title={title}>
        <Select label="Lanes" value={g.lanes} options={[1, 2, 3, 4].slice(0, most).map((n) => [n, String(n)] as const)} onChange={(lanes) => change({ lanes })} />
        {armFields(g, change, true)}
        {g.route.trim() && <Select label="Number goes" value={g.place} options={[['own', 'Own line'], ['right', 'Own line, right'], ['beside', 'Beside last name']]} onChange={(place) => change({ place })} />}
      </Group>
    );
  };

  const list = <T extends Arm>(items: T[], i: number, c: Partial<NoInfer<T>>): T[] => items.map((v, j) => (j === i ? { ...v, ...c } : v));

  return (
    <>
      <div className="pad">
        <div className="row">
          <span>Language</span>
          <Seg<Lang> label="Language" value={doc.lang} onChange={(lang) => set({ lang })}
            options={[['en', 'Eng'], ['cy', 'Welsh'], ['gd', 'Gaelic'], ['other', 'Other']]} />
        </div>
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
          <Select label="From a" value={doc.approach} options={APPROACH} onChange={(approach) => set({ approach })} />
          <SegRow label="Sides" value={doc.sideLegend} onChange={(sideLegend) => set({ sideLegend })} options={[['below', 'Below'], ['above', 'Above']]} />
          {doc.exits.map((x, i) => (
            <Group key={i} field={`exits.${i}`} first={!i} title={`Exit ${i + 1}`} summary={says(x)} onRemove={() => set({ exits: doc.exits.filter((_, j) => j !== i) })}>
              {armFields(x, (c) => set({ exits: list(doc.exits, i, c) }), false,
                <Num label="Angle °" value={x.bearing} min={-135} max={135} step={5} onChange={(bearing) => set({ exits: list(doc.exits, i, { bearing }) })} />)}
            </Group>
          ))}
          <p className="note">0° is straight ahead, −90° left, 90° right.</p>
          <button type="button" className="btn add" disabled={doc.exits.length >= 5} onClick={() => { set({ exits: [...doc.exits, { ...arm('Town', 'B4301', 'nonprimary'), bearing: 45 }] }); toggle(`exits.${doc.exits.length}`); }}>Add exit</button>
        </>
      )}

      {doc.type === 'junction' && (
        <>
          <h3>Junction</h3>
          <Select label="From a" value={doc.approach} options={APPROACH} onChange={(approach) => set({ approach })} />
          <SegRow label="Sides" value={doc.sideLegend} onChange={(sideLegend) => set({ sideLegend })} options={[['below', 'Below'], ['above', 'Above']]} />
          {(['left', 'ahead', 'right'] as const).map((k) => (
            <Group key={k} field={`junction.${k}`} first={k === 'left'} title={k} summary={says(doc.junction[k])}>
              {armFields(doc.junction[k], (c) => set({ junction: { ...doc.junction, [k]: { ...doc.junction[k], ...c } } }))}
            </Group>
          ))}
        </>
      )}

      {doc.type === 'stack' && (
        <>
          <h3>Directions</h3>
          {doc.rows.map((r, i) => (
            <Group key={i} field={`rows.${i}`} first={!i} title={`Direction ${i + 1}`} summary={says(r)} onRemove={() => set({ rows: doc.rows.filter((_, j) => j !== i) })}>
              {armFields(r, (c) => set({ rows: list(doc.rows, i, c) }), false,
                <Select label="Arrow" value={r.angle} onChange={(angle) => set({ rows: list(doc.rows, i, { angle }) })}
                  options={[[0, 'Ahead'], [-90, 'Left'], [90, 'Right'], [-45, 'Half left'], [45, 'Half right']]} />)}
            </Group>
          ))}
          <button type="button" className="btn add" disabled={doc.rows.length >= 3} onClick={() => { set({ rows: [...doc.rows, { ...arm('Town', 'A40'), angle: 0 }] }); toggle(`rows.${doc.rows.length}`); }}>Add direction</button>
          <Area field="junctionName" label="Junction name" value={doc.junctionName} onChange={(junctionName) => set({ junctionName })} />
          <Own {...loose('junctionName')} />
        </>
      )}

      {doc.type === 'flag' && (
        <>
          <h3>Destination</h3>
          <div data-field="flag">
          <SegRow label="Points" value={doc.flag.dir} onChange={(dir) => set({ flag: { ...doc.flag, dir } })} options={[['left', 'Left'], ['right', 'Right']]} />
          <Text label="Distance" value={doc.flag.distance} placeholder="½ m" onChange={(distance) => set({ flag: { ...doc.flag, distance } })} />
          {armFields(doc.flag, (c) => set({ flag: { ...doc.flag, ...c } }), true)}
          </div>
        </>
      )}

      {doc.type === 'confirm' && (
        <>
          <h3>Distances</h3>
          <Text field="confirm.route" label="This road" value={doc.confirm.route} onChange={(route) => set({ confirm: { ...doc.confirm, route } })} />
          <Own {...loose('confirm.route')} />
          {doc.confirm.dests.map((d, i) => {
            const change = (c: Partial<typeof d>) => set({ confirm: { ...doc.confirm, dests: doc.confirm.dests.map((v, j) => (j === i ? { ...v, ...c } : v)) } });
            return (
              <Group key={i} field={`confirm.dests.${i}`} first={!i} title={`Place ${i + 1}`} summary={[d.name, d.miles].filter(Boolean).join(' · ')} onRemove={() => set({ confirm: { ...doc.confirm, dests: doc.confirm.dests.filter((_, j) => j !== i) } })}>
                <Text label="Name" value={d.name} onChange={(name) => change({ name })} />
                {bilingual && <Text label={altLabel} value={d.alt} onChange={(alt) => change({ alt })} />}
                <Text label="Miles" value={d.miles} onChange={(miles) => change({ miles })} />
                <Own fonts={letterings} value={d.font} onChange={(font) => change({ font })} />
              </Group>
            );
          })}
          <button type="button" className="btn add" onClick={() => { set({ confirm: { ...doc.confirm, dests: [...doc.confirm.dests, { name: 'Town', alt: '', miles: '5' }] } }); toggle(`confirm.dests.${doc.confirm.dests.length}`); }}>Add place</button>
        </>
      )}

      {doc.type === 'motorway' && (
        <>
          <h3>Junction</h3>
          <Text field="motorway.junction" label="Number" value={doc.motorway.junction} onChange={(junction) => set({ motorway: { ...doc.motorway, junction } })} />
          <Own {...loose('motorway.junction')} label="No. lettering" />
          <Text field="motorway.distance" label="Miles" value={doc.motorway.distance} onChange={(distance) => set({ motorway: { ...doc.motorway, distance } })} />
          <Own {...loose('motorway.distance')} label="Miles lettering" />
          <SegRow label="Exit side" value={doc.motorway.arrow} onChange={(arrow) => set({ motorway: { ...doc.motorway, arrow } })} options={[['left', 'Left'], ['right', 'Right']]} />
          <Group field="motorway.arm" title="Leads to">
            <Area label="Names" value={doc.motorway.arm.names} onChange={(names) => set({ motorway: { ...doc.motorway, arm: { ...doc.motorway.arm, names } } })} />
            {bilingual && <Area label={altLabel} value={doc.motorway.arm.alt} onChange={(alt) => set({ motorway: { ...doc.motorway, arm: { ...doc.motorway.arm, alt } } })} />}
            <Text label="Route" value={doc.motorway.arm.route} onChange={(route) => set({ motorway: { ...doc.motorway, arm: { ...doc.motorway.arm, route } } })} />
            <Check label="In brackets" checked={doc.motorway.arm.bracket} onChange={(bracket) => set({ motorway: { ...doc.motorway, arm: { ...doc.motorway.arm, bracket } } })} />
            <Own fonts={letterings} value={doc.motorway.arm.font} onChange={(font) => set({ motorway: { ...doc.motorway, arm: { ...doc.motorway.arm, font } } })} />
          </Group>
        </>
      )}

      {doc.type === 'lanes' && (
        <>
          <h3>Lanes</h3>
          <Select label="Sign" value={L.layout} onChange={(layout) => lane({ layout })}
            options={[['wedge', 'At the exit (chevrons)'], ['plain', 'Before the exit'], ['split', 'Road splits in two']]} />
          <Select label="Sign is on" value={status} options={options(signStatuses('lanes'))} onChange={setLaneRoad} />
          {!split && <SegRow label="Exit side" value={L.side} onChange={(side) => lane({ side })} options={[['left', 'Left'], ['right', 'Right']]} />}
          {(!strict || status === 'motorway') && (
            <>
              <Text field="lanes.junction" label="Junction no." value={L.junction} onChange={(junction) => lane({ junction })} />
              <Own {...loose('lanes.junction')} label="No. lettering" />
            </>
          )}
          {L.layout === 'plain' && (
            <>
              {strict ? (
                <Select field="lanes.distance" label="Miles" value={L.distance} onChange={(distance) => lane({ distance })}
                  options={[...new Set(['', ...LANE_DISTANCES, L.distance])].map((v) => [v, v || 'None'] as const)} />
              ) : <Text field="lanes.distance" label="Miles" value={L.distance} onChange={(distance) => lane({ distance })} />}
              <Own {...loose('lanes.distance')} label="Miles lettering" />
            </>
          )}
          {L.layout !== 'plain' && <SegRow label="Chevrons" value={L.chevrons} onChange={(chevrons) => lane({ chevrons })} options={[['auto', 'Auto'], ['low', 'Low'], ['raised', 'Raised']]} />}
          {laneGroup('exit', split ? 'Left branch' : 'Leaving', 2)}
          {laneGroup('ahead', split ? 'Right branch' : 'Ahead', split ? 2 : 4)}
        </>
      )}

      {doc.type === 'plate' && (
        <>
          <h3>Message</h3>
          <Area field="plate" label="Text" rows={4} value={doc.plate.lines} onChange={(lines) => set({ plate: { ...doc.plate, lines } })} />
          {bilingual && <Area label={altLabel} rows={4} value={doc.plate.alt} onChange={(alt) => set({ plate: { ...doc.plate, alt } })} />}
          <Own fonts={letterings} value={doc.plate.font} onChange={(font) => set({ plate: { ...doc.plate, font } })} />
          <p className="note">A blank line starts a second message.</p>
        </>
      )}

      <h3>Sign settings</h3>
      <div className="pad">
        {doc.type !== 'motorway' && doc.type !== 'lanes' && doc.type !== 'custom' && <Select label="Background" value={status} options={strict ? options(signStatuses(doc.type)) : ALL} onChange={setRoad} />}
        <Select label="x-height" value={used.xh} onChange={(xh) => set({ xh })}
          options={[[0, `${walking ? 'Usual' : 'Recommended'} (${xHeightFor({ ...used, status })?.want ?? 100} mm)`] as const, ...heights.map((v) => [v, `${v} mm`] as const)]} />
        {!walking && <Num label="Speed mph" value={doc.speed} min={20} max={70} step={5} onChange={(speed) => set({ speed })} />}
        {status === 'cycle' && <Check label="Tourist places only" checked={doc.brown} onChange={(brown) => set({ brown })} />}
        <SegRow label="Lock" value={strict ? 'strict' : 'free'} onChange={(v) => setStrict(v === 'strict')}
          options={[['strict', 'Strict'], ['free', 'Free edit']]} />
        {strict && <p className="note">Free edit also gives each part its own choice of lettering.</p>}
      </div>

      {status === 'pedestrian' && (
        <>
          <h3>Pedestrian colours</h3>
          <div className="pad">
            <Select label="Background" value={doc.walking.bg} options={PALETTE.slice(1)} onChange={(bg) => set({ walking: { ...doc.walking, bg } })} />
            <Select label="Lettering" value={doc.walking.fg} options={PALETTE.slice(1)} onChange={(fg) => set({ walking: { ...doc.walking, fg } })} />
            <Check label="Border" checked={doc.walking.border} onChange={(border) => set({ walking: { ...doc.walking, border } })} />
          </div>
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

import { CUSTOM_SCHEMES } from '../engine/custom';
import type { CustomDoc, CustomLine } from '../engine/model';
import { X_HEIGHTS } from '../lint/audit';
import { useContext } from 'react';
import { Area, Group, Num, OpenGroup, SegRow, Select, Text } from './controls';

export function CustomEditor({ doc, set, fontOptions }: { doc: CustomDoc; set: (c: Partial<CustomDoc>) => void; fontOptions: readonly (readonly [string, string])[] }) {
  const { toggle } = useContext(OpenGroup);
  const change = (i: number, c: Partial<CustomLine>) => set({ lines: doc.lines.map((v, j) => (j === i ? { ...v, ...c } : v)) });
  return (
    <>
      <h3>Lines</h3>
      {doc.lines.map((l, i) => (
        <Group key={i} field={`lines.${i}`} first={!i} title={`Line ${i + 1}`} summary={l.text} onRemove={() => set({ lines: doc.lines.filter((_, j) => j !== i) })}>
          <Area label="Text" rows={1} value={l.text} onChange={(text) => change(i, { text })} />
          <Select label="Lettering" value={l.font} options={fontOptions} onChange={(font) => change(i, { font })} />
          <Num label="Size" value={l.size} min={0.4} max={2} step={0.1} onChange={(size) => change(i, { size })} />
          <Text label="Language" value={l.lang} onChange={(lang) => change(i, { lang })} placeholder="en" />
        </Group>
      ))}
      <button type="button" className="btn add" onClick={() => { set({ lines: [...doc.lines, { text: 'Text', font: 'noto-latin', size: 1, dir: 'ltr', lang: '' }] }); toggle(`lines.${doc.lines.length}`); }}>Add line</button>
      <h3>Sign settings</h3>
      <div className="pad">
        <Select label="Colours" value={doc.scheme} options={Object.entries(CUSTOM_SCHEMES).map(([k, v]) => [k, v.label] as const)} onChange={(scheme) => set({ scheme })} />
        <Select label="x-height" value={doc.xh} options={X_HEIGHTS.map((v) => [v, `${v} mm`] as const)} onChange={(xh) => set({ xh })} />
        <SegRow label="Align" value={doc.align} onChange={(align) => set({ align })} options={[['start', 'Edge'], ['centre', 'Centre']]} />
      </div>
      <p className="note">Neither standard covers other scripts. Spacing follows the UK rules, and your own font can be added under Alphabets.</p>
    </>
  );
}

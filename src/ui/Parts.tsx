import type { Box } from '../engine/scene';

/** What a field is called, for people who cannot see where they are clicking. */
const NAMES: Record<string, string> = {
  junctionName: 'junction name', flag: 'destination', plate: 'plate wording', exit: 'exit plaque', dests: 'places',
  distance: 'distance', bottom: 'bottom of the sign', street: 'street name', marker: 'route marker', speed: 'speed limit', word: 'message',
  'official.plate': 'plate underneath', 'confirm.route': 'road number', 'motorway.arm': 'destinations', 'motorway.junction': 'junction number',
  'motorway.distance': 'distance', 'lanes.exit': 'destinations leaving', 'lanes.ahead': 'destinations ahead', 'lanes.junction': 'junction number', 'lanes.distance': 'distance', 'junction.left': 'left direction', 'junction.right': 'right direction', 'junction.ahead': 'ahead direction',
};
const LISTS: Record<string, string> = { rows: 'direction', exits: 'exit', 'confirm.dests': 'place', shields: 'shield', lines: 'line' };

export function partName(field: string): string {
  if (NAMES[field]) return NAMES[field];
  const at = field.lastIndexOf('.');
  const list = LISTS[field.slice(0, at)];
  return list ? `${list} ${Number(field.slice(at + 1)) + 1}` : field;
}

/** One clickable area per field, around everything that field draws. */
export function partsOf(boxes: Box[]): (Box & { field: string })[] {
  const all = new Map<string, Box[]>();
  boxes.forEach((b) => { if (b.field) all.set(b.field, [...(all.get(b.field) ?? []), b]); });
  return [...all].map(([field, list]) => {
    const x = Math.min(...list.map((b) => b.x)), y = Math.min(...list.map((b) => b.y));
    return { field, x, y, w: Math.max(...list.map((b) => b.x + b.w)) - x, h: Math.max(...list.map((b) => b.y + b.h)) - y };
  });
}

export function Parts({ boxes, w, h, selected, onPick }: { boxes: Box[]; w: number; h: number; selected: string; onPick: (field: string) => void }) {
  const pct = (v: number, of: number) => `${(v / of) * 100}%`;
  return (
    <div className="parts">
      {partsOf(boxes).map((p) => (
        <button type="button" key={p.field} className="part" aria-pressed={p.field === selected} aria-label={`Change the ${partName(p.field)}`} title={`Change the ${partName(p.field)}`}
          style={{ left: pct(p.x, w), top: pct(p.y, h), width: pct(p.w, w), height: pct(p.h, h) }} onClick={() => onPick(p.field)} />
      ))}
    </div>
  );
}

'use client';
import { Modal } from '../Modal';

const MAC = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);
export const MOD = MAC ? '⌘' : 'Ctrl';

const GROUPS: [string, [string, string][]][] = [
  ['Picking', [['Click', 'Pick what is on top'], [`Shift or ${MOD} click`, 'Add to or take from the pick'], ['Drag on empty space', 'Draw a box round things'], [`${MOD} A`, 'Pick everything'], ['Escape', 'Let go']]],
  ['Moving', [['Drag', 'Move, snapping to the grid, the guides and the gold box'], ['Alt while dragging', 'No snapping'], ['Shift while dragging', 'Keep to one direction'], ['Arrow keys', 'Nudge one grid step'], ['Shift and arrow keys', 'Nudge eight steps']]],
  ['Editing', [['Click on words', 'Type straight onto the sign'], ['Enter', 'Type into the picked words'], ['T', 'Add text'], ['R  O  L', 'Add a rectangle, circle or line'], [`${MOD} D`, 'Copy in place'], [`${MOD} C  and  ${MOD} V`, 'Copy and paste'], ['Delete', 'Take it off the sign'], [`${MOD} Z  and  ${MOD} Shift Z`, 'Undo and redo']]],
  ['Layers', [[']  and  [', 'Bring forward, send back'], [`${MOD} ]  and  ${MOD} [`, 'To the top, to the bottom'], [`${MOD} G  and  ${MOD} Shift G`, 'Tie together, untie'], [`${MOD} Shift L`, 'Lock or unlock'], [`${MOD} Shift H`, 'Hide or show']]],
  ['View', [['Scroll wheel', 'Zoom 10%'], ['Shift and scroll', 'Zoom 1%'], [`${MOD} and scroll`, 'Zoom 25%'], ['Alt and scroll', 'Move the view'], ['Space and drag', 'Move the view'], ['Shift 1', 'Fit the whole sign'], ['Shift 2', 'Zoom to the pick'], ['+  and  −', 'Zoom in and out']]],
];

/** Every key, in one place. */
export function Keys({ onClose }: { onClose: () => void }) {
  return (
    <Modal title="Keys and mouse" onClose={onClose}>
      <div className="keys-grid">
        {GROUPS.map(([title, rows]) => (
          <section key={title}>
            <h3 className="cap">{title}</h3>
            <dl>{rows.map(([k, v]) => <div key={k}><dt><kbd>{k}</kbd></dt><dd>{v}</dd></div>)}</dl>
          </section>
        ))}
      </div>
    </Modal>
  );
}

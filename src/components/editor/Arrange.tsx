'use client';
import { useState } from 'react';
import type { Do } from './Do';
import { Icon, type IconName } from '../Icon';
import { MOD } from './Keys';

function Btn({ icon, label, run, off, on }: { icon: IconName; label: string; run: () => void; off?: boolean; on?: boolean }) {
  return <button type="button" className="ib sm" aria-label={label} title={label} aria-pressed={on} disabled={off} onClick={run}><Icon name={icon} size={16} /></button>;
}

/** Lining up, spacing, stacking, locking and copying, for one part or several. */
export function Arrange({ count, act, locked, tied, unit, board }: { count: number; act: Do; locked: boolean; tied: boolean; unit?: 'mm' | 'in'; board?: boolean }) {
  const here = board ? 'board' : 'sign';
  const many = count > 1;
  const [gap, setGap] = useState(unit === 'in' ? 1 : 25);
  return (
    <>
      <h3 className="cap">{many ? 'Line up' : `Place on the ${here}`}</h3>
      <div className="tools" role="group" aria-label={many ? 'Line up with each other' : `Place on the ${here}`}>
        <Btn icon="left" label={many ? 'Line up left edges' : 'To the left edge'} run={() => act.align('left')} />
        <Btn icon="centre" label={many ? 'Line up centres' : `Centre across the ${here}`} run={() => act.align('centre')} />
        <Btn icon="right" label={many ? 'Line up right edges' : 'To the right edge'} run={() => act.align('right')} />
        <Btn icon="top" label={many ? 'Line up top edges' : 'To the top edge'} run={() => act.align('top')} />
        <Btn icon="middle" label={many ? 'Line up middles' : `Centre down the ${here}`} run={() => act.align('middle')} />
        <Btn icon="bottom" label={many ? 'Line up bottom edges' : 'To the bottom edge'} run={() => act.align('bottom')} />
      </div>
      {many && (
        <>
          <div className="tools" role="group" aria-label="Space out evenly">
            <Btn icon="across" label="Space out evenly across (needs three)" run={() => act.distribute('across')} off={count < 3} />
            <Btn icon="down" label="Space out evenly down (needs three)" run={() => act.distribute('down')} off={count < 3} />
          </div>
          {unit && (
            <div className="stackrow">
              <button type="button" className="btn small" onClick={() => act.stack(gap)}>Stack, one below the next</button>
              <label>Gap <input type="number" min={0} step={unit === 'in' ? 0.25 : 5} value={gap} aria-label={`Gap between stacked signs in ${unit}`} onChange={(e) => setGap(Math.max(0, Number(e.target.value) || 0))} /> {unit}</label>
            </div>
          )}
          <div className="tools" role="group" aria-label="Centre on the sign">
            <button type="button" className="btn small" onClick={() => act.align('centre', 'sign')}>Centre across the sign</button>
            <button type="button" className="btn small" onClick={() => act.align('middle', 'sign')}>Centre down the sign</button>
          </div>
        </>
      )}
      <h3 className="cap">Arrange</h3>
      <div className="tools" role="group" aria-label="Which sits on which">
        <Btn icon="front" label={`Bring to front (${MOD} ])`} run={() => act.arrange('front')} />
        <Btn icon="up" label="Bring forward ( ] )" run={() => act.arrange('forward')} />
        <Btn icon="chev" label="Send back ( [ )" run={() => act.arrange('backward')} />
        <Btn icon="back" label={`Send to back (${MOD} [)`} run={() => act.arrange('back')} />
      </div>
      <div className="tools" role="group" aria-label="Copy, lock, hide and tie together">
        <Btn icon="copy" label={`Copy in place (${MOD} D)`} run={act.duplicate} />
        <Btn icon={locked ? 'lock' : 'unlock'} label={locked ? 'Unlock' : `Lock (${MOD} Shift L)`} on={locked} run={() => act.lock(!locked)} />
        <Btn icon="off" label={`Hide (${MOD} Shift H)`} run={() => act.hide(true)} />
        {many && <Btn icon="group" label={`Tie together (${MOD} G)`} run={act.tie} />}
        {tied && <Btn icon="x" label={`Untie (${MOD} Shift G)`} run={act.untie} />}
      </div>
    </>
  );
}

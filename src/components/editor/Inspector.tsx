'use client';
import Link from 'next/link';
import type { Built } from '@/engine/layout';
import type { Doc } from '@/engine/model';
import type { Issue } from '@/engine/scene';
import type { Change as Departure } from '@/lib/changes';
import { partPanel, signPanel, typeOf, type Options } from '@/lib/fields';
import { Icon } from '../Icon';
import { editsOf, findItem, isFreeDoc, partName } from '@/lib/fields';
import { tiedTogether } from '@/lib/actions';
import { Arrange } from './Arrange';
import type { Do } from './Do';
import { Fields, type Change } from './Fields';

interface Props {
  doc: Doc; built: Built; strict: boolean; fonts: Options; selected: string[]; act: Do; onSelect: (keys: string[]) => void; change: Change;
  departures: Departure[]; issues: Issue[]; onFont: () => void; className: string; show: 'edit' | 'rules' | 'all';
}

function RuleCheck({ departures, issues, change, onSelect }: Pick<Props, 'departures' | 'issues' | 'change' | 'onSelect'>) {
  const problems = issues.filter((i) => i.level === 'fail' || i.level === 'warn' || (i.level === 'info' && /load|fetch/i.test(i.title)));
  if (!departures.length && !problems.length) return null;
  return (
    <>
      <h3 className="cap" id="rule-check">Rule check</h3>
      {departures.map((c) => (
        <div className="fix" key={c.id}>
          <p>{c.text}</p>
          <button type="button" className="btn small" onClick={() => { change(c.fix); if (c.action === 'Remove it') onSelect([]); }}>{c.action}</button>
        </div>
      ))}
      {problems.map((i, n) => (
        <div className={`fix${i.level === 'fail' ? '' : ' warn'}`} key={`${i.title}-${n}`}>
          <p><b>{i.title}.</b> {i.detail}</p>
          {i.ref && <small>{i.ref}</small>}
        </div>
      ))}
    </>
  );
}

export function Inspector({ doc, built, strict, fonts, selected, act, onSelect, change, departures, issues, onFont, className, show }: Props) {
  const ctx = { built, fonts };
  const one = selected.length === 1 ? selected[0] : '';
  const part = one ? partPanel(ctx, doc, one) : null;
  const locked = selected.length > 0 && selected.every((k) => editsOf(doc).locked?.includes(k));
  const check = <RuleCheck departures={departures} issues={issues} change={change} onSelect={onSelect} />;

  if (show === 'rules') {
    return (
      <aside className={`side r ${className}`} aria-label="Rule check">
        {check}
        {!departures.length && !issues.some((i) => i.level === 'fail' || i.level === 'warn') && <p className="hint">Nothing to fix.</p>}
      </aside>
    );
  }

  if (selected.length > 1) {
    return (
      <aside className={`side r ${className}`} aria-label="Several picked">
        <div className="pt">
          <h3>{selected.length} picked</h3>
          <button type="button" className="btn small" onClick={act.remove}><Icon name="bin" size={15} /> Delete</button>
        </div>
        <ul className="places picked">
          {selected.map((k) => { const n = partName(doc, k, built); return <li key={k}><button type="button" className="go" onClick={() => onSelect([k])}><small>{n.kind}</small><b>{n.name || n.kind}</b></button></li>; })}
        </ul>
        <Arrange count={selected.length} act={act} locked={locked} tied={tiedTogether(doc, selected)} unit={isFreeDoc(doc) ? (built.unit === 'in' ? 'in' : 'mm') : undefined} />
        {check}
      </aside>
    );
  }

  if (part) {
    return (
      <aside className={`side r ${className}`} aria-label={part.title}>
        <div className="pt">
          <h3>{part.title}</h3>
          {part.remove && <button type="button" className="btn small" onClick={act.remove}><Icon name="bin" size={15} /> Delete</button>}
        </div>
        <Fields key={one} fields={part.fields} change={change} scope={one} onFont={onFont} />
        <Arrange count={1} act={act} locked={locked} tied={tiedTogether(doc, selected)} board={!!findItem(doc, selected[0])?.parent} />
        {check}
      </aside>
    );
  }

  const sign = signPanel(ctx, doc);
  const listed = typeOf(doc) === 'official' || !!doc.picture;
  return (
    <aside className={`side r ${className}`} aria-label="Sign">
      <div className="pt"><h3>{sign.title}</h3></div>
      <Fields fields={sign.fields} change={change} scope="sign" onFont={onFont} />
      {sign.rows.length > 0 && (
        <>
          <h3 className="cap">{sign.rowsTitle}</h3>
          <ul className="places">
            {sign.rows.map((r) => (
              <li key={r.key}>
                <button type="button" className="go" onClick={() => onSelect([r.key])}>{r.small && <small>{r.small}</small>}<b>{r.name}</b></button>
                {r.remove && sign.rows.length > 1 && <button type="button" className="bin" aria-label={`Delete ${r.name}`} title="Delete" onClick={() => change(r.remove!)}><Icon name="bin" size={15} /></button>}
              </li>
            ))}
          </ul>
        </>
      )}
      {sign.add && (
        <button type="button" className="btn small" onClick={() => { const [next, key] = sign.add!.run(doc); change(() => next); onSelect([key]); }}><Icon name="plus" size={14} /> {sign.add.label}</button>
      )}
      {listed && built.parts.filter((p) => p.key.startsWith('art.')).length > 0 && (
        <>
          <h3 className="cap">Colours and pieces</h3>
          <p className="hint">Pick a piece here, or click it on the sign, to change its colour, size and place.</p>
          <ul className="places">
            {built.parts.filter((p) => p.key.startsWith('art.')).map((p) => (
              <li key={p.key}><button type="button" className="go" onClick={() => onSelect([p.key])}><b>{partName(doc, p.key, built).name}</b></button></li>
            ))}
          </ul>
        </>
      )}
      {listed && <Link className="btn small" href="/library/">Choose a different sign</Link>}
      {check}
      <h3 className="cap">Measurements</h3>
      <dl className="sum">{built.specs.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
    </aside>
  );
}

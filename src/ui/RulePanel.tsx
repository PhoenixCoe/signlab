import { usedColours } from '../export/files';
import type { Built } from '../engine/layout';
import { sceneToSvg, type Issue } from '../engine/scene';

const WORD = { pass: 'Pass', warn: 'Check', fail: 'Fail', info: 'Note' } as const;

export function RulePanel({ issues, built, country }: { issues: Issue[]; built: Built; country: 'uk' | 'us' }) {
  const fails = issues.filter((i) => i.level === 'fail').length;
  // What needs doing comes first; the rules already met are folded away underneath.
  const open = (['fail', 'warn', 'info'] as const).flatMap((level) => issues.filter((i) => i.level === level));
  const passed = issues.filter((i) => i.level === 'pass');
  const row = (i: Issue, n: number) => (
    <li key={n}>
      <span className={`chip ${i.level}`}>{WORD[i.level]}</span>
      <div><strong>{i.title}</strong><p>{i.detail}{i.ref && ` (${i.ref})`}</p></div>
    </li>
  );
  return (
    <aside className="side right" aria-label="Rule check">
      <h3>Rule check</h3>
      <p className="note" role="status">{fails ? `${fails} ${fails === 1 ? 'violation' : 'violations'}` : 'No violations found'}</p>
      <ul className="checks">{open.map(row)}</ul>
      {passed.length > 0 && (
        <details className="passed">
          <summary>{passed.length} {passed.length === 1 ? 'rule' : 'rules'} met</summary>
          <ul className="checks">{passed.map(row)}</ul>
        </details>
      )}
      <h3>Specification</h3>
      <table className="spec">
        <tbody>
          {built.specs.map(([k, v]) => <tr key={k}><td>{k}</td><td>{v}</td></tr>)}
        </tbody>
      </table>
      <h3>Colours</h3>
      <table className="spec">
        <tbody>
          {usedColours(sceneToSvg(built), country).map((c) => (
            <tr key={c.hex}>
              <td><span className="swatch" style={{ background: c.hex }} />{c.name}</td>
              <td>{c.hex}{c.ref && <><br />{c.ref}</>}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </aside>
  );
}

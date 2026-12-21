import { RULEBOOK } from '../data/rulebook';

export function Rules({ country }: { country: 'uk' | 'us' }) {
  return (
    <main className="page">
      <div className="rules">
        <h2>{country === 'uk' ? 'UK rules: TSRGD 2016' : 'US rules: MUTCD 11th Edition'}</h2>
        <p>“Checked” means the figures were read from the published pages. “Not yet checked” means treat them with care.</p>
        {RULEBOOK[country].map((s) => (
          <section key={s.title}>
            <h3>{s.title}</h3>
            <span className={`status ${s.status === 'open' ? 'open' : ''}`}>{s.status === 'checked' ? 'Checked' : 'Not yet checked'}</span> <small>{s.source}</small>
            {s.blocks.map((b, i) => (
              <div key={i}>
                {b.heading && <h4>{b.heading}</h4>}
                {b.list && <ul>{b.list.map((t) => <li key={t}>{t}</li>)}</ul>}
                {b.head && (
                  <table>
                    <thead><tr>{b.head.map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
                    <tbody>
                      {b.rows!.map((r, j) => (
                        <tr key={j}>
                          {r.map((c, k) => <td key={k}>{/^#[0-9A-F]{6}$/i.test(c) && <span className="swatch" style={{ background: c }} />}{c}</td>)}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            ))}
          </section>
        ))}
      </div>
    </main>
  );
}

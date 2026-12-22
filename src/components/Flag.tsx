import type { Country } from '@/lib/catalog';

/** Five-point star with its centre at (x, y). */
const star = (x: number, y: number, r: number) => Array.from({ length: 10 }, (_, i) => {
  const a = (Math.PI / 5) * i - Math.PI / 2, d = i % 2 ? r * 0.382 : r;
  return `${(x + Math.cos(a) * d).toFixed(3)},${(y + Math.sin(a) * d).toFixed(3)}`;
}).join(' ');

/** Stars of the Stars and Stripes in their official places: nine rows, six and five alternating. */
const STARS = Array.from({ length: 9 }, (_, row) => Array.from({ length: row % 2 ? 5 : 6 }, (_, j) => star(0.633 * (row % 2 ? 2 + 2 * j : 1 + 2 * j), 0.5385 * (row + 1), 0.308)));

/** The flag of a country, drawn as a picture so that it shows on every computer. */
export function Flag({ country, height = 18 }: { country: Country; height?: number }) {
  const title = country === 'uk' ? 'United Kingdom' : 'United States';
  if (country === 'uk') {
    return (
      <svg className="flag" role="img" aria-label={title} width={height * 2} height={height} viewBox="0 0 60 30">
        <clipPath id="flag-uk"><path d="M30 15h30v15zv15H0zH0V0zV0h30z" /></clipPath>
        <rect width="60" height="30" fill="#012169" />
        <path d="M0 0 60 30M60 0 0 30" stroke="#fff" strokeWidth="6" />
        <path d="M0 0 60 30M60 0 0 30" clipPath="url(#flag-uk)" stroke="#C8102E" strokeWidth="4" />
        <path d="M30 0v30M0 15h60" stroke="#fff" strokeWidth="10" />
        <path d="M30 0v30M0 15h60" stroke="#C8102E" strokeWidth="6" />
      </svg>
    );
  }
  return (
    <svg className="flag" role="img" aria-label={title} width={height * 1.9} height={height} viewBox="0 0 19 10">
      <rect width="19" height="10" fill="#fff" />
      {Array.from({ length: 7 }, (_, i) => <rect key={i} y={(10 / 13) * i * 2} width="19" height={10 / 13} fill="#B22234" />)}
      <rect width="7.6" height="5.385" fill="#3C3B6E" />
      {STARS.flat().map((p, i) => <polygon key={i} points={p} fill="#fff" />)}
    </svg>
  );
}

export const STANDARD: Record<Country, { name: string; rules: string }> = {
  uk: { name: 'United Kingdom', rules: 'TSRGD 2016' },
  us: { name: 'United States', rules: 'MUTCD' },
};

/** The few line icons the screens use. */
const PATHS = {
  undo: 'M9 4L4 9l5 5M4 9h10a6 6 0 010 12h-3',
  redo: 'M15 4l5 5-5 5M20 9H10a6 6 0 000 12h3',
  bin: 'M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14M10 11v6M14 11v6',
  pen: 'M4 20l1-5L16 4l4 4L9 19zM14 6l4 4',
  text: 'M5 7V4h14v3M12 4v16M8 20h8',
  search: 'M4 4h11v11H4zM15 15l6 6',
  eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9.5v5M9.500 12h5',
  off: 'M4 4l16 16M2 12s4-7 10-7c2 0 3.700.6 5.200 1.600M22 12s-4 7-10 7c-2 0-3.700-.6-5.200-1.600',
  warn: 'M12 3L2 21h20zM12 10v5M12 18v.5',
  tick: 'M4 12l6 6L20 6',
  x: 'M5 5l14 14M19 5L5 19',
  chev: 'M5 9l7 7 7-7',
  plus: 'M12 4v16M4 12h16',
  minus: 'M4 12h16',
} as const;
export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 18 }: { name: IconName; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="square" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  );
}

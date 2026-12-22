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
  lock: 'M6 11h12v9H6zM9 11V7a3 3 0 016 0v4',
  unlock: 'M6 11h12v9H6zM9 11V7a3 3 0 015.500-1.600',
  copy: 'M8 8h12v12H8zM4 16V4h12',
  front: 'M9 9h11v11H9zM4 4h11v5M4 4v11h5',
  back: 'M4 4h11v11H4zM9 9h11v11H9z',
  group: 'M4 4h7v7H4zM13 13h7v7h-7zM11 7.500h4v4M7.500 11v4h4',
  left: 'M4 3v18M8 6h12v4H8zM8 14h7v4H8z',
  centre: 'M12 3v18M5 6h14v4H5zM8 14h8v4H8z',
  right: 'M20 3v18M4 6h12v4H4zM9 14h7v4H9z',
  top: 'M3 4h18M6 8v12h4V8zM14 8v7h4V8z',
  middle: 'M3 12h18M6 5v14h4V5zM14 8v8h4V8z',
  bottom: 'M3 20h18M6 4v12h4V4zM14 9v7h4V9z',
  across: 'M4 3v18M20 3v18M9 8h6v8H9z',
  down: 'M3 4h18M3 20h18M8 9h8v6H8z',
  keys: 'M3 6h18v12H3zM7 10h2M11 10h2M15 10h2M7 14h10',
  fit: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5',
  image: 'M3 5h18v14H3zM3 16l5-5 4 4 3-3 6 6M15 9h.5',
  up: 'M12 19V5M6 11l6-6 6 6',
  more: 'M5 12h.5M12 12h.5M19 12h.5',
} as const;
export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 18 }: { name: IconName; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="square" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  );
}

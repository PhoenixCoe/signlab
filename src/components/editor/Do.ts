import type { Align, Stack } from '@/lib/actions';

/** Everything that can be done to the picked parts, so that the panels, menu and keys all do the same thing. */
export interface Do {
  duplicate: () => void;
  copy: () => void;
  paste: () => void;
  remove: () => void;
  align: (how: Align, to?: 'parts' | 'sign') => void;
  distribute: (axis: 'across' | 'down') => void;
  stack: (gap: number) => void;
  arrange: (how: Stack) => void;
  lock: (on: boolean) => void;
  hide: (on: boolean) => void;
  tie: () => void;
  untie: () => void;
  selectAll: () => void;
  fit: () => void;
  toSelection: () => void;
  edit: () => void;
  shortcuts: () => void;
}

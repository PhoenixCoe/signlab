/** Undo and redo. A whole drag, or typing that follows on within a second, is one step. */
import { useCallback, useReducer } from 'react';

export interface History<T> { past: T[]; now: T; future: T[]; at: number; tag: string }
export type Act<T> = { type: 'set'; change: (v: T) => T; at: number; tag: string } | { type: 'undo' } | { type: 'redo' };

const LIMIT = 200;
const JOIN_MS = 1000;

export function step<T>(h: History<T>, a: Act<T>): History<T> {
  if (a.type === 'undo') return h.past.length ? { past: h.past.slice(0, -1), now: h.past[h.past.length - 1], future: [h.now, ...h.future], at: 0, tag: '' } : h;
  if (a.type === 'redo') return h.future.length ? { past: [...h.past, h.now], now: h.future[0], future: h.future.slice(1), at: 0, tag: '' } : h;
  const next = a.change(h.now);
  if (next === h.now || JSON.stringify(next) === JSON.stringify(h.now)) return h;
  const join = !!a.tag && a.tag === h.tag && h.past.length > 0 && (a.tag.startsWith('drag') || a.at - h.at < JOIN_MS);
  return { past: join ? h.past : [...h.past, h.now].slice(-LIMIT), now: next, future: [], at: a.at, tag: a.tag };
}

export function useHistory<T>(initial: T) {
  const [h, send] = useReducer(step<T>, initial, (now): History<T> => ({ past: [], now, future: [], at: 0, tag: '' }));
  const set = useCallback((change: (v: T) => T, tag = '') => send({ type: 'set', change, at: Date.now(), tag }), []);
  const undo = useCallback(() => send({ type: 'undo' }), []);
  const redo = useCallback(() => send({ type: 'redo' }), []);
  return { value: h.now, set, undo, redo, canUndo: h.past.length > 0, canRedo: h.future.length > 0 };
}

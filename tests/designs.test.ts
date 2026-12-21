import { beforeEach, describe, expect, it } from 'vitest';
import { adoptOld, listDesigns } from '../src/lib/designs';
import { defaultDoc } from '../src/engine/model';

const store = new Map<string, string>();
Object.assign(globalThis, {
  localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) },
  window: new EventTarget(),
});

describe('the sign kept by the first SignLab', () => {
  beforeEach(() => store.clear());
  it('becomes a recent sign, once', () => {
    const doc = defaultDoc();
    store.set('signlab', JSON.stringify({ doc: { country: 'uk', uk: { type: 'motorway' }, us: doc.us }, strict: true }));
    adoptOld();
    adoptOld();
    const all = listDesigns();
    expect(all).toHaveLength(1);
    expect(all[0].doc.uk.type).toBe('motorway');
    expect(all[0].doc.uk.rows).toEqual(doc.uk.rows);
    expect(store.has('signlab')).toBe(false);
  });
  it('does nothing when there is none, or it cannot be read', () => {
    adoptOld();
    store.set('signlab', 'not json');
    adoptOld();
    expect(listDesigns()).toHaveLength(0);
  });
});

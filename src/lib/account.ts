'use client';
/** Who is signed in, and keeping their recent signs the same here and in their account. */
import { useEffect, useState } from 'react';
import { ACCOUNT_EVENT, cloudOn, pull, push, refreshWho, savedWho, session, takeReturn, type Who } from './cloud';
import { DESIGNS_EVENT, gone, listDesigns, noteGone, replaceDesigns, usable, type Design } from './designs';

interface Held { designs: Design[]; gone: Record<string, number> }

/** The newer copy of each sign wins, and a deletion beats any copy older than it. */
function merge(a: Held, b: Held): Held {
  const dead: Record<string, number> = { ...a.gone };
  for (const [id, at] of Object.entries(b.gone)) dead[id] = Math.max(at, dead[id] ?? 0);
  const best = new Map<string, Design>();
  for (const d of [...a.designs, ...b.designs]) if (!best.has(d.id) || best.get(d.id)!.updated < d.updated) best.set(d.id, d);
  return { gone: dead, designs: [...best.values()].filter((d) => !(dead[d.id] >= d.updated)).sort((x, y) => y.updated - x.updated) };
}
const read = (v: unknown): Held => {
  const o = (v && typeof v === 'object' ? v : {}) as Partial<Held>;
  return { designs: Array.isArray(o.designs) ? o.designs.filter(usable) : [], gone: o.gone && typeof o.gone === 'object' ? o.gone : {} };
};

let busy: Promise<void> | null = null;
export function syncNow(): Promise<void> {
  if (!cloudOn || !session()) return Promise.resolve();
  busy ??= (async () => {
    const there = read(await pull());
    const here: Held = { designs: listDesigns(), gone: gone() };
    const both = merge(here, there);
    noteGone(both.gone);
    if (JSON.stringify(both.designs) !== JSON.stringify(here.designs)) replaceDesigns(both.designs);
    if (JSON.stringify(both) !== JSON.stringify(there)) await push(both);
  })().catch(() => { /* offline, or the table is not there yet: the signs stay in this browser */ }).finally(() => { busy = null; });
  return busy;
}

let started = false;
let timer: ReturnType<typeof setTimeout> | undefined;
function start() {
  if (started) return;
  started = true;
  window.addEventListener(DESIGNS_EVENT, (e) => {
    if ((e as CustomEvent).detail?.fromAccount) return;
    clearTimeout(timer);
    timer = setTimeout(() => void syncNow(), 2500);
  });
  void (async () => {
    await takeReturn().catch(() => null);
    if (session()) { await refreshWho().catch(() => undefined); await syncNow(); }
  })();
}

export function useAccount(): { who: Who | null; ready: boolean } {
  const [state, set] = useState<{ who: Who | null; ready: boolean }>({ who: null, ready: false });
  useEffect(() => {
    const look = () => set({ who: session() ? savedWho() : null, ready: true });
    window.addEventListener(ACCOUNT_EVENT, look);
    start();
    look();
    return () => window.removeEventListener(ACCOUNT_EVENT, look);
  }, []);
  return state;
}

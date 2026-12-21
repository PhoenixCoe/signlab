/** The signs made on this device. They stay in this browser unless the person signs in with PMC ID. */
import { defaultDoc, noEdits, type Doc } from '@/engine/model';

export interface Design { id: string; name: string; doc: Doc; created: number; updated: number }

const KEY = 'pmc:signlab:designs';
const PREFS = 'pmc:signlab:prefs';
const GONE = 'pmc:signlab:gone';
const MOST = 100;
export const DESIGNS_EVENT = 'pmc:signlab:designs';

const COLOUR = /^(#[0-9a-fA-F]{3,8}|none|)$/;
const COLOUR_KEYS = new Set(['fill', 'stroke', 'bg', 'fg', 'border', 'colour']);
/** A colour is written straight into the drawing, so nothing but a colour may be one. `walking.border` is a yes or no. */
export function clean<T>(value: T, key = ''): T {
  if (typeof value === 'string') return (COLOUR_KEYS.has(key) && !COLOUR.test(value) ? '' : value) as T;
  if (Array.isArray(value)) return value.map((v) => clean(v, key)) as T;
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, clean(v, k)])) as T;
  return value;
}

const plain = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
/** Lays what was saved over a fresh sign, group by group, so that nothing added since is ever missing. */
function fill(base: unknown, saved: unknown): unknown {
  if (!plain(base) || !plain(saved)) return saved === undefined || saved === null ? base : saved;
  const out: Record<string, unknown> = { ...base };
  for (const [k, v] of Object.entries(saved)) out[k] = fill(base[k], v);
  return out;
}

/** A sign saved by an older version is filled out with whatever has been added since. */
export function revive(doc: Partial<Doc>): Doc {
  const base = { ...defaultDoc(), edits: noEdits() };
  return clean(fill(base, doc) as Doc);
}

export const usable = (d: unknown): d is Design => !!d && typeof (d as Design).id === 'string' && typeof (d as Design).name === 'string' && !!(d as Design).doc?.uk;

export function listDesigns(): Design[] {
  try {
    const all = JSON.parse(localStorage.getItem(KEY) || '[]');
    return Array.isArray(all) ? all.filter(usable).sort((a, b) => b.updated - a.updated) : [];
  } catch { return []; }
}
export const getDesign = (id: string): Design | null => {
  const d = listDesigns().find((v) => v.id === id);
  return d ? { ...d, doc: revive(d.doc) } : null;
};

function write(all: Design[], quiet = false): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(all.sort((a, b) => b.updated - a.updated).slice(0, MOST)));
    window.dispatchEvent(new CustomEvent(DESIGNS_EVENT, { detail: { fromAccount: quiet } }));
    return true;
  } catch { return false; }
}
export const saveDesign = (d: Design) => write([d, ...listDesigns().filter((v) => v.id !== d.id)]);
export const removeDesign = (id: string) => { noteGone({ ...gone(), [id]: Date.now() }); return write(listDesigns().filter((v) => v.id !== id)); };
/** Which signs have been deleted and when, so that another device does not bring them back. */
export function gone(): Record<string, number> {
  try { const g = JSON.parse(localStorage.getItem(GONE) || '{}'); return g && typeof g === 'object' ? g : {}; } catch { return {}; }
}
export function noteGone(all: Record<string, number>) {
  try { localStorage.setItem(GONE, JSON.stringify(Object.fromEntries(Object.entries(all).sort((a, b) => b[1] - a[1]).slice(0, 200)))); } catch { /* storage blocked */ }
}
/** Puts a whole list back, as when it comes from the account. */
export const replaceDesigns = (all: Design[]) => write(all.filter(usable), true);

export function createDesign(name: string, doc: Doc): Design {
  const now = Date.now();
  const d: Design = { id: `s${now.toString(36)}${Math.random().toString(36).slice(2, 6)}`, name, doc, created: now, updated: now };
  saveDesign(d);
  return d;
}

/** The first SignLab kept only the sign being worked on. It becomes a recent sign, so an update never loses it. */
export function adoptOld(): void {
  try {
    const saved = JSON.parse(localStorage.getItem('signlab') || 'null');
    if (!saved?.doc?.uk) return;
    const now = Date.now();
    if (saveDesign({ id: `s${now.toString(36)}old`, name: 'Last sign', doc: revive(saved.doc), created: now, updated: now })) localStorage.removeItem('signlab');
  } catch { /* nothing readable to carry over */ }
}

export interface Prefs { country: 'uk' | 'us'; snap: boolean }
export function readPrefs(): Prefs {
  let p: Partial<Prefs> = {};
  try { p = JSON.parse(localStorage.getItem(PREFS) || '{}') ?? {}; } catch { /* first visit */ }
  return { country: p.country === 'us' ? 'us' : 'uk', snap: p.snap !== false };
}
export function writePrefs(change: Partial<Prefs>) {
  try { localStorage.setItem(PREFS, JSON.stringify({ ...readPrefs(), ...change })); } catch { /* storage blocked */ }
}

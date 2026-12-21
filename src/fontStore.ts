/**
 * Fonts the user supplies are kept in this browser only (IndexedDB) and never sent anywhere.
 * Bundled script fonts are fetched the first time a sign needs one.
 */
import arabic from '@fontsource/noto-sans-arabic/files/noto-sans-arabic-arabic-500-normal.woff2?url';
import devanagari from '@fontsource/noto-sans-devanagari/files/noto-sans-devanagari-devanagari-500-normal.woff2?url';
import chinese from '@fontsource/noto-sans-sc/files/noto-sans-sc-chinese-simplified-500-normal.woff2?url';
import latin from '@fontsource/noto-sans/files/noto-sans-latin-500-normal.woff2?url';
import cyrillic from '@fontsource/noto-sans/files/noto-sans-cyrillic-500-normal.woff2?url';
import greek from '@fontsource/noto-sans/files/noto-sans-greek-500-normal.woff2?url';
import { registerAtlas, unregisterAtlas } from './engine/fonts';
import { registerShapingFont, hasShapingFont } from './engine/shaped';
import { atlasFromFont, measure, toSfnt, type FontMetrics } from './engine/ttfAtlas';

export const BUNDLED: Record<string, { label: string; url: string }> = {
  'noto-latin': { label: 'Noto Sans (Latin)', url: latin },
  'noto-cyrillic': { label: 'Noto Sans (Cyrillic)', url: cyrillic },
  'noto-greek': { label: 'Noto Sans (Greek)', url: greek },
  'noto-arabic': { label: 'Noto Sans Arabic', url: arabic },
  'noto-devanagari': { label: 'Noto Sans Devanagari', url: devanagari },
  'noto-sc': { label: 'Noto Sans (Chinese, simplified)', url: chinese },
};

const loading = new Map<string, Promise<void>>();
export function loadBundled(key: string): Promise<void> {
  const font = BUNDLED[key];
  if (!font || hasShapingFont(key)) return Promise.resolve();
  let job = loading.get(key);
  if (!job) {
    job = fetch(font.url)
      .then((r) => { if (!r.ok) throw new Error(`Could not fetch ${font.label}`); return r.arrayBuffer(); })
      .then((b) => registerShapingFont(key, font.label, b))
      .catch((e) => { loading.delete(key); throw e; });
    loading.set(key, job);
  }
  return job;
}

export type Role = 'transport-medium' | 'motorway' | 'script';
export interface UserFont { key: string; role: Role; name: string; data: ArrayBuffer; metrics: FontMetrics }

const open = () => new Promise<IDBDatabase>((ok, fail) => {
  const req = indexedDB.open('signlab', 1);
  req.onupgradeneeded = () => req.result.createObjectStore('fonts', { keyPath: 'key' });
  req.onsuccess = () => ok(req.result);
  req.onerror = () => fail(req.error);
});
const store = async <T,>(mode: IDBTransactionMode, work: (s: IDBObjectStore) => IDBRequest<T>) => {
  const db = await open();
  return new Promise<T>((ok, fail) => {
    const req = work(db.transaction('fonts', mode).objectStore('fonts'));
    req.onsuccess = () => ok(req.result);
    req.onerror = () => fail(req.error);
  });
};

async function register(f: UserFont) {
  // UK alphabets: 100 units per stroke width. Capitals are 5.6 sw; Motorway capitals fill the 8 sw tile.
  if (f.role === 'transport-medium') registerAtlas('transport-medium', await atlasFromFont(f.data.slice(0), 'transport-medium', f.name));
  else if (f.role === 'motorway') registerAtlas('motorway', await atlasFromFont(f.data.slice(0), 'motorway', f.name, 800));
  else await registerShapingFont(f.key, f.name, f.data.slice(0));
}

export async function addFont(file: File, role: Role): Promise<UserFont> {
  const data = await file.arrayBuffer();
  const metrics = measure(await toSfnt(data.slice(0)));
  const font: UserFont = { key: role === 'script' ? `user-${file.name}` : role, role, name: file.name, data, metrics };
  await register(font);
  // Private windows may refuse storage; the font then lasts until the page is closed.
  await store('readwrite', (s) => s.put(font)).catch(() => undefined);
  return font;
}

export async function removeFont(f: UserFont) {
  if (f.role !== 'script') unregisterAtlas(f.role);
  await store('readwrite', (s) => s.delete(f.key)).catch(() => undefined);
}

export async function restoreFonts(): Promise<UserFont[]> {
  const saved = await store<UserFont[]>('readonly', (s) => s.getAll() as IDBRequest<UserFont[]>).catch(() => [] as UserFont[]);
  const ok: UserFont[] = [];
  for (const f of saved) {
    try { await register(f); ok.push(f); } catch { /* A font that no longer parses is left out. */ }
  }
  return ok;
}

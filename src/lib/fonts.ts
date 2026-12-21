/** Fetches the sign alphabets that ship with the site, once. Nothing is drawn until they are in. */
import { loadShipped } from '../engine/builtin';

let job: Promise<void> | null = null;
export function loadSignFonts(): Promise<void> {
  job ??= loadShipped(async (file) => {
    const r = await fetch(`/fonts/${file}`);
    if (!r.ok) throw new Error(`Could not fetch ${file}`);
    return r.arrayBuffer();
  }).catch((e) => { job = null; throw e; });
  return job;
}

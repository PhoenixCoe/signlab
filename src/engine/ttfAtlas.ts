/** Turn a TrueType, OpenType or WOFF2 file into the path atlas the layout engine uses. */
import * as hb from 'harfbuzzjs';
import type { Atlas } from './fonts';

const isWoff2 = (d: Uint8Array) => d[0] === 0x77 && d[1] === 0x4f && d[2] === 0x46 && d[3] === 0x32;

let worker: Worker | null = null;
let asked = 0;
const waiting = new Map<number, { ok: (v: Uint8Array) => void; no: (e: Error) => void }>();

function inWorker(data: Uint8Array): Promise<Uint8Array> {
  if (!worker) {
    worker = new Worker(new URL('./woff2.worker.ts', import.meta.url));
    worker.onmessage = (e: MessageEvent<{ id: number; out?: Uint8Array; error?: string }>) => {
      const job = waiting.get(e.data.id);
      waiting.delete(e.data.id);
      if (e.data.out) job?.ok(e.data.out); else job?.no(new Error(e.data.error));
    };
    worker.onerror = () => { waiting.forEach((job) => job.no(new Error('The font unpacker did not start.'))); waiting.clear(); worker = null; };
  }
  return new Promise((ok, no) => {
    const id = ++asked;
    waiting.set(id, { ok, no });
    worker!.postMessage({ id, data });
  });
}

export async function toSfnt(buffer: ArrayBuffer): Promise<Uint8Array> {
  const data = new Uint8Array(buffer);
  if (!isWoff2(data)) return data;
  if (typeof Worker !== 'undefined') return inWorker(data);
  const { default: decompress } = await import(/* webpackIgnore: true */ 'woff2-encoder/decompress');
  return decompress(data);
}

/** Apply (x, y) → (x·k, (baseline − y)·k) to an SVG path made of absolute commands. */
export function flipPath(d: string, k: number, baseline: number): string {
  return d.replace(/([MLQC])([^MLQCZ]*)/g, (_, cmd: string, args: string) => {
    const n = args.split(/[\s,]+/).filter(Boolean).map(Number);
    const out: number[] = [];
    for (let i = 0; i + 1 < n.length; i += 2) out.push(Math.round(n[i] * k), Math.round((baseline - n[i + 1]) * k));
    return cmd + out.join(' ');
  });
}

const wanted = (u: number) => (u >= 32 && u <= 0x17f) || [0x2018, 0x2019, 0x201c, 0x201d, 0x2013, 0x2014, 0x2026, 0x2032, 0x2033, 0x2153, 0x2154, 0x2190, 0x2191, 0x2192, 0x2193, 0xe000].includes(u);

export interface FontMetrics { upem: number; capHeight: number; xHeight: number; ascender: number; descender: number }

export function openFont(data: Uint8Array) {
  const face = new hb.Face(new hb.Blob(data));
  const font = new hb.Font(face);
  return { face, font };
}

/** Ink metrics measured from the outlines themselves, in font units. */
export function measure(data: Uint8Array): FontMetrics {
  const { face, font } = openFont(data);
  const ext = (ch: string) => {
    const gid = font.glyph(ch.codePointAt(0)!);
    return gid ? font.glyphExtents(gid) : undefined;
  };
  const top = (ch: string) => ext(ch)?.yBearing;
  const bottom = (ch: string) => { const e = ext(ch); return e ? e.yBearing + e.height : undefined; };
  const h = font.hExtents();
  return {
    upem: face.upem,
    capHeight: top('H') ?? Math.round(face.upem * 0.7),
    xHeight: top('x') ?? Math.round(face.upem * 0.5),
    ascender: top('h') ?? h.ascender,
    descender: bottom('p') ?? h.descender,
  };
}

/**
 * Build an alphabet with capitals `cap` units tall.
 * UK alphabets use 100 units per stroke width (capitals 560), US alphabets capitals 1000.
 */
export async function atlasFromFont(buffer: ArrayBuffer, id: string, label: string, cap = 560): Promise<Atlas> {
  const { face, font } = openFont(await toSfnt(buffer));
  const H = font.glyph(72);
  const box = H === undefined ? undefined : font.glyphExtents(H);
  if (!box || !box.height) throw new Error('This font has no capital H to measure, so it cannot be scaled to sign units.');
  const baseline = box.yBearing + box.height;
  const k = cap / -box.height;
  const glyphs: Atlas['glyphs'] = {};
  // Copy the list first: HarfBuzz can grow its memory while glyphs are read, which detaches a view into it.
  for (const u of Array.from(face.collectUnicodes())) {
    if (!wanted(u)) continue;
    const gid = font.glyph(u);
    if (gid === undefined) continue;
    const d = font.glyphToPath(gid);
    const adv = Math.round(font.glyphHAdvance(gid) * k);
    const e = font.glyphExtents(gid);
    if (!d && u !== 32) continue; // mapped but empty: treat as missing
    glyphs[String.fromCodePoint(u)] = [
      adv,
      flipPath(d, k, baseline),
      e && e.width ? [Math.round(e.xBearing * k), Math.round((baseline - e.yBearing) * k), Math.round((e.xBearing + e.width) * k), Math.round((baseline - e.yBearing - e.height) * k)] : null,
    ];
  }
  const x = glyphs.x?.[2];
  return { id, label, unit: cap === 560 ? 'sw100' : 'cap1000', cap, x: x ? -x[1] : Math.round(cap / 1.4), source: 'Loaded from your font file.', glyphs };
}

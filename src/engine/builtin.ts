/** The real font files that ship in public/fonts, turned into layout alphabets when the app starts. */
import tiles from '../data/tiles.json';
import { registerShipped, type Atlas, type FontId } from './fonts';
import { atlasFromFont } from './ttfAtlas';

export interface Shipped { label: string; files: string[]; cap: number; widths?: 'medium' | 'heavy'; source: string }

const LAW = 'Spaced on the tile widths drawn in TSRGD 2016 Schedule 17.';
const RG2005 = 'Roadgeek 2005 by Michael D. Adams';
const fhwa = (s: string, file = s.toLowerCase()): Shipped => ({
  label: `FHWA Series ${s === 'EM' ? 'E(M)' : s}`, files: [`fhwa-${file}.ttf`], cap: 1000,
  source: 'Roadgeek 2014 by Sammi De Guzman (MIT), drawn from the FHWA Standard Alphabets.',
});

/** Later files in a list replace characters from earlier ones. */
export const SHIPPED_FONTS: Record<FontId, Shipped> = {
  'transport-medium': { label: 'Transport Medium', files: ['transport-medium.otf', 'transport-medium-extras.otf'], cap: 560, widths: 'medium', source: `${RG2005}; fractions and feet marks from TSRGD Schedule 17. ${LAW}` },
  'transport-heavy': { label: 'Transport Heavy', files: ['transport-heavy.otf', 'ag-transport-heavy.otf', 'transport-heavy-extras.otf'], cap: 560, widths: 'heavy', source: `AG Transport Heavy (OGL) with ${RG2005} for accented letters. ${LAW}` },
  motorway: { label: 'Motorway (permanent)', files: ['motorway-permanent.otf'], cap: 800, source: 'Traced from TSRGD 2016 Schedule 17 Part 3 (Open Government Licence).' },
  'motorway-temporary': { label: 'Motorway (temporary)', files: ['motorway-temporary.otf'], cap: 800, source: 'Traced from TSRGD 2016 Schedule 17 Part 4 (Open Government Licence).' },
  'fhwa-b': fhwa('B'), 'fhwa-c': fhwa('C'), 'fhwa-d': fhwa('D'), 'fhwa-e': fhwa('E'), 'fhwa-eem': fhwa('EEM'), 'fhwa-em': fhwa('EM'), 'fhwa-f': fhwa('F'),
};

export const SHIPPED_IDS = Object.keys(SHIPPED_FONTS) as FontId[];

/** Move every x in a path of absolute commands. */
export const shiftPath = (d: string, dx: number) => d.replace(/([MLQC])([^MLQCZ]*)/g, (_, cmd: string, args: string) => {
  const n = args.trim().split(/[\s,]+/).map(Number);
  return cmd + n.map((v, i) => (i % 2 ? v : Math.round(v + dx))).join(' ');
});

/** Give each letter the tile width the law draws for it; an accented letter takes its base letter's tile. */
function onTiles(atlas: Atlas, widths: Record<string, number>) {
  for (const [c, g] of Object.entries(atlas.glyphs)) {
    const w = widths[c] ?? widths[c.normalize('NFD')[0]];
    if (w === undefined || w === g[0]) continue;
    const dx = (w - g[0]) / 2;
    atlas.glyphs[c] = [w, shiftPath(g[1], dx), g[2] && [Math.round(g[2][0] + dx), g[2][1], Math.round(g[2][2] + dx), g[2][3]]];
  }
}

export async function buildShipped(id: FontId, read: (file: string) => Promise<ArrayBuffer>): Promise<Atlas> {
  const spec = SHIPPED_FONTS[id];
  const parts = await Promise.all(spec.files.map(async (f) => atlasFromFont(await read(f), id, spec.label, spec.cap)));
  const atlas: Atlas = { ...parts[0], glyphs: {} };
  // A glyph with no width is only there so that the file can be measured.
  for (const p of parts) for (const [c, g] of Object.entries(p.glyphs)) if (g[0]) atlas.glyphs[c] = g;
  if (spec.widths) onTiles(atlas, (tiles as unknown as Record<string, Record<string, number>>)[spec.widths]);
  const x = atlas.glyphs.x?.[2];
  return { ...atlas, x: x ? -x[1] : Math.round(spec.cap / 1.4), source: spec.source };
}

export async function loadShipped(read: (file: string) => Promise<ArrayBuffer>) {
  await Promise.all((Object.keys(SHIPPED_FONTS) as FontId[]).map(async (id) => registerShipped(id, await buildShipped(id, read))));
}

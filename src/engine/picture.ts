/** Any library picture on its own, at a chosen width, with its pieces named where it can be taken apart. */
import index from '../data/signs/index.json';
import { clusters } from './parts';
import { parseArt } from './svgart';
import { mul, parseTransform, type M } from './path';
import { group, part, type Issue, type Node, type Scene } from './scene';

export type Entry = [id: string, country: string, category: string, code: string, name: string, w: number, h: number];
export const LIBRARY = index as unknown as Entry[];
const BY_ID = new Map(LIBRARY.map((e) => [e[0], e]));
export const entryById = (id: string) => BY_ID.get(id);

const FILES = new Map<string, Promise<string[]>>();
/** The pictures of one category, fetched the first time one of them is wanted. */
export function categoryArt(country: string, category: string): Promise<string[]> {
  const key = `${country}-${category}`;
  let job = FILES.get(key);
  if (!job) {
    job = import(`../data/signs/${key}.json`).then((m) => m.default as string[]);
    job.catch(() => FILES.delete(key));
    FILES.set(key, job);
  }
  return job;
}

const ART = new Map<string, string>();
export const hasPicture = (id: string) => ART.has(id);
export const pictureSvg = (id: string) => ART.get(id);
export async function loadPicture(id: string): Promise<void> {
  const e = BY_ID.get(id);
  if (!e || ART.has(id)) return;
  const list = await categoryArt(e[1], e[2]);
  ART.set(id, list[Number(id.slice(id.lastIndexOf('-') + 1))]);
}

/** Flattens nested groups so that every shape can be measured and grouped on its own. */
function flat(nodes: Node[], m: M, out: Node[]) {
  for (const n of nodes) {
    if (n.k === 'group') flat(n.nodes, mul(m, parseTransform(n.tf)), out);
    else if (n.k === 'path') {
      const t = mul(m, parseTransform(n.tf));
      out.push({ ...n, tf: `matrix(${t.map((v) => +v.toFixed(6)).join(' ')})` });
    }
  }
}

export function layoutPicture(picture: { id: string; width: number }, unit: 'mm' | 'in'): Scene & { missing: string[] } {
  const e = BY_ID.get(picture.id);
  const svg = ART.get(picture.id);
  const issues: Issue[] = [];
  const box = svg ? /viewBox="([^"]+)"/.exec(svg)?.[1].split(/[\s,]+/).map(Number) : undefined;
  const [vx, vy, vw, vh] = box ?? [0, 0, e?.[5] ?? 1, e?.[6] ?? 1];
  const W = picture.width, k = W / vw, H = vh * k;
  let nodes: Node[] = [];
  if (!svg) issues.push({ level: 'info', title: 'Fetching the artwork', detail: 'The drawing appears as soon as it has loaded.' });
  else {
    const parsed = parseArt(svg);
    const tf = `scale(${+k.toFixed(6)}) translate(${-vx} ${-vy})`;
    if (parsed) {
      const shapes: Node[] = [];
      flat(parsed, [1, 0, 0, 1, 0, 0], shapes);
      nodes = [group(tf, clusters(shapes, parseTransform(tf), 'art'))];
    } else {
      // Kept whole, as a picture within the picture, so that its own styles cannot touch anything else.
      const src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
      nodes = [part('art.0', [{ k: 'raw', svg: `<image x="0" y="0" width="${+W.toFixed(3)}" height="${+H.toFixed(3)}" href="${src}"/>` }])];
    }
  }
  const size = (v: number) => (unit === 'in' ? `${+v.toFixed(2)} in` : `${Math.round(v)} mm`);
  return {
    w: W, h: H, unitMm: unit === 'in' ? 25.4 : 1, unit, nodes, tiles: [], missing: [], issues,
    specs: [['Sign', e ? `${e[3]} ${e[4]}` : picture.id], ['Width', size(W)], ['Height', size(H)]],
  };
}

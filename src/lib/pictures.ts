/** Pictures the user brings: read, shrunk to a size the browser can keep with the design, and turned into a data address. */
export const PICTURE_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml', 'image/gif'];
/** The longest side kept, in pixels. More than this only fills the space the browser has for saving designs. */
const LONGEST = 1600;

export interface Picture { src: string; ratio: number; name: string; note?: string }

const read = (file: Blob) => new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = () => no(r.error); r.readAsDataURL(file); });
const load = (src: string) => new Promise<HTMLImageElement>((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('That file could not be read as a picture.')); i.src = src; });

export async function readPicture(file: File): Promise<Picture> {
  if (!PICTURE_TYPES.includes(file.type)) throw new Error(`${file.name || 'That file'} is not a picture this can use. Use PNG, JPEG, WebP, GIF or SVG.`);
  const raw = await read(file);
  const img = await load(raw);
  const w = img.naturalWidth || img.width || 300, h = img.naturalHeight || img.height || 300;
  const ratio = w / h;
  // Drawings stay as drawings.
  if (file.type === 'image/svg+xml') return { src: raw, ratio, name: file.name };
  const k = Math.min(1, LONGEST / Math.max(w, h));
  if (k === 1 && file.size < 400_000) return { src: raw, ratio, name: file.name };
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
  const keep = file.type === 'image/jpeg' ? 'image/jpeg' : 'image/png';
  const src = c.toDataURL(keep, 0.88);
  return { src, ratio, name: file.name, note: k < 1 ? `Shrunk to ${c.width} by ${c.height} pixels so that it can be saved with the design.` : undefined };
}

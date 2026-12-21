/** A picture of a whole sign, for the cards on Home and in the Library. */
import { build, resolve } from '@/engine/layout';
import type { Doc } from '@/engine/model';
import { artworkFor, hasArtwork, loadArtwork, officialById } from '@/engine/official';
import { fontsWanted } from '@/engine/own';
import { hasPicture, loadPicture } from '@/engine/picture';
import { sceneToSvg } from '@/engine/scene';
import { BUNDLED, loadBundled, restoreFonts } from '@/fontStore';
import { editsOf, typeOf, usesOwn } from './fields';
import { loadSignFonts } from './fonts';

export const svgUrl = (svg: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;

let own: Promise<unknown> | null = null;

export async function thumbnail(doc: Doc): Promise<string> {
  await loadSignFonts();
  own ??= restoreFonts().catch(() => []);
  await own;
  const type = typeOf(doc);
  const placed = [...(type === 'free' && !doc.picture ? doc.free.items : []), ...editsOf(doc).added].filter((i) => i.kind === 'sign').map((i) => i.sign);
  const art = [...placed.filter((id) => officialById(id)), ...(doc.country === 'uk' && doc.uk.type === 'official' && !doc.picture ? artworkFor(doc.uk.official) : [])].filter((id) => !hasArtwork(id));
  const pictures = [...placed.filter((id) => !officialById(id)), ...(doc.picture ? [doc.picture.id] : [])].filter((id) => !hasPicture(id));
  await Promise.all([
    ...fontsWanted(doc).filter((k) => k in BUNDLED).map(loadBundled),
    art.length ? loadArtwork(art) : null,
    ...pictures.map(loadPicture),
  ]);
  const strict = !usesOwn(doc);
  return svgUrl(sceneToSvg(build(resolve(doc, strict), strict)));
}

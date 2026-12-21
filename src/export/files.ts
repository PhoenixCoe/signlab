/** File naming, downloading and the specification sheet. */
import { UK, US } from '../engine/colors';
import type { Built } from '../engine/layout';
import type { Doc } from '../engine/model';
import { officialFor } from '../engine/official';
import { entryById } from '../engine/picture';
import { nodeToSvg, sceneToSvg, type Issue, type Scene } from '../engine/scene';

export type Format = 'svg' | 'png' | 'jpeg' | 'pdf' | 'json';
export const EXTENSION: Record<Format, string> = { svg: 'svg', png: 'png', jpeg: 'jpg', pdf: 'pdf', json: 'json' };

/** A file name that survives every operating system; the extension is added by the caller. */
export const cleanName = (name: string) =>
  name.normalize('NFC').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '-').replace(/\.(svg|png|jpe?g|pdf|json)$/i, '').replace(/^[.\s]+|[.\s]+$/g, '').slice(0, 120) || 'sign';

export const defaultName = (doc: Doc, scene: Scene, failed: boolean) => {
  const type = doc.picture ? entryById(doc.picture.id)?.[3] ?? 'sign' : doc.country !== 'uk' ? doc.us.type : doc.uk.type === 'official' ? officialFor(doc.uk.official).code : doc.uk.type;
  const size = scene.unit === 'in' ? `${Math.round(scene.w)}x${Math.round(scene.h)}in` : `${Math.round(scene.w * scene.unitMm)}x${Math.round(scene.h * scene.unitMm)}mm`;
  return `signlab-${doc.country}-${type}-${size}${failed ? '-not-compliant' : ''}`;
};

/** SVG with its size in millimetres at the chosen print scale. All lettering is already outlines. */
export function svgAtScale(scene: Scene, scale: number): string {
  if (scale === 1) return sceneToSvg(scene, { physical: true });
  const mm = (v: number) => +((v * scene.unitMm) / scale).toFixed(3);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${scene.w} ${scene.h}" width="${mm(scene.w)}mm" height="${mm(scene.h)}mm">${scene.nodes.map((n) => nodeToSvg(n)).join('')}</svg>`;
}

const SWATCHES = [...Object.values(UK), ...Object.values(US)];

export function usedColours(svg: string, country: 'uk' | 'us') {
  const set = country === 'uk' ? Object.values(UK) : Object.values(US);
  return [...new Set([...svg.matchAll(/fill="(#[0-9a-f]{3,6})"/gi)].map((m) => m[1].toUpperCase()))]
    .map((hex) => set.find((s) => s.hex === hex) ?? SWATCHES.find((s) => s.hex === hex) ?? { hex, name: 'Custom', ref: '' });
}

/** CMYK values listed for the UK palette, read from the swatch references. */
export const UK_CMYK: Record<string, [number, number, number, number]> = {
  ...Object.fromEntries(Object.values(UK).flatMap((s) => {
    const m = /CMYK (\d+)\/(\d+)\/(\d+)\/(\d+)/.exec(s.ref);
    return m ? [[s.hex, [+m[1], +m[2], +m[3], +m[4]]]] : [];
  })),
  [UK.white.hex]: [0, 0, 0, 0],
  [UK.black.hex]: [0, 0, 0, 100],
};

export function specSheet(doc: Doc, built: Built, issues: Issue[], strict: boolean) {
  const mm = (v: number) => +(v * built.unitMm).toFixed(2);
  return {
    app: 'SignLab',
    generated: new Date().toISOString(),
    standard: doc.picture ? 'Community drawing, not checked' : (doc.country === 'uk' ? doc.uk.type : doc.us.type) === 'free' ? 'None' : doc.country === 'uk' ? 'TSRGD 2016 and Traffic Signs Manual Chapter 7' : 'MUTCD 11th Edition',
    mode: strict ? 'strict' : 'free edit',
    rulesPassed: !issues.some((i) => i.level === 'fail'),
    size: { mm: { width: mm(built.w), height: mm(built.h) }, inches: { width: +(mm(built.w) / 25.4).toFixed(3), height: +(mm(built.h) / 25.4).toFixed(3) } },
    specification: Object.fromEntries(built.specs),
    colours: usedColours(sceneToSvg(built), doc.country),
    ruleCheck: issues,
    changes: doc.edits,
    design: doc.picture ? doc.picture : ['custom', 'free'].includes(doc.country === 'uk' ? doc.uk.type : doc.us.type) ? doc[(doc.country === 'uk' ? doc.uk.type : doc.us.type) as 'custom' | 'free'] : doc[doc.country],
  };
}

export function download(data: Blob, name: string) {
  const url = URL.createObjectURL(data);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

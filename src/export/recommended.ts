/** The export settings the dialog opens with. */
import type { Scene } from '../engine/scene';
import type { Format } from './files';
import { MAX_PAGE } from './pdf';

export const SCALES = [1, 2, 5, 10, 20, 50] as const;
export const DPIS = [72, 96, 150, 300, 600] as const;

export const RECOMMENDED = {
  format: 'png' as Format,
  /** The usual resolution for print. */
  dpi: 300,
  /** JPEG quality, per cent. */
  quality: 95,
  /** Longest side, in pixels, that the recommended print scale stays within. */
  longestSide: 8000,
};

/** Vector files at full size; pictures at the largest print scale that stays a sensible size at 300 DPI. */
export function recommendedScale(scene: Pick<Scene, 'w' | 'h' | 'unitMm'>, format: Format): number {
  if (format === 'svg' || format === 'json') return 1;
  const mm = Math.max(scene.w, scene.h) * scene.unitMm;
  const fits = (s: number) => (format === 'pdf' ? ((mm / s) * 72) / 25.4 <= MAX_PAGE : (mm / s / 25.4) * RECOMMENDED.dpi <= RECOMMENDED.longestSide);
  return SCALES.find(fits) ?? SCALES[SCALES.length - 1];
}

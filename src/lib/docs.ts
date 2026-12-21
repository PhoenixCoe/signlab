/** Starting points: a fresh description of each kind of sign. */
import { DEFAULT_OFFICIAL, defaultDoc, freeStart, type Doc, type OfficialDoc } from '../engine/model';
import { officialFor } from '../engine/official';

export function newDoc(current: Doc, type: string): Doc {
  const start = defaultDoc();
  if (type === 'free') {
    const free = freeStart(current.country === 'us' ? 'in' : 'mm');
    return current.country === 'uk' ? { ...current, uk: { ...current.uk, type: 'free' }, free } : { ...current, us: { ...current.us, type: 'free' }, free };
  }
  if (type === 'custom') return current.country === 'uk' ? { ...current, uk: { ...start.uk, type: 'custom' }, custom: start.custom } : { ...current, us: { ...start.us, type: 'custom' }, custom: start.custom };
  return current.country === 'uk'
    ? { ...current, uk: { ...start.uk, lang: 'en', type: type as Doc['uk']['type'] } }
    : { ...current, us: { ...start.us, type: type as Doc['us']['type'] } };
}

/** Everything that may change when a different sign is picked starts again. */
export const pickSign = (id: string): OfficialDoc => {
  const sign = officialFor({ ...DEFAULT_OFFICIAL, id });
  return { ...DEFAULT_OFFICIAL, id: sign.id, plate: -1 };
};

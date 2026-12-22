/** The guard that keeps a TSRGD sign a TSRGD sign: what may be typed or added on it, and how to leave the standard on purpose. */
import type { Doc } from '@/engine/model';
import type { Field } from './fields';
import { typeOf } from './fields';

/** A UK sign made to TSRGD that has not been unlocked. Blank squares, other scripts and community drawings are not held to it. */
export const guarded = (d: Doc): boolean => d.country === 'uk' && !d.picture && !d.unlocked && typeOf(d) !== 'free' && typeOf(d) !== 'custom';
/** A UK TSRGD sign that was unlocked, and can be locked again. */
export const unlockedUk = (d: Doc): boolean => d.country === 'uk' && !d.picture && !!d.unlocked && typeOf(d) !== 'free' && typeOf(d) !== 'custom';

export const leaveStandard = (d: Doc): Doc => ({ ...d, unlocked: true });
export const lockStandard = (d: Doc): Doc => ({ ...d, unlocked: false });

const WHAT: Record<string, string> = { text: 'text', symbol: 'a symbol', arrow: 'an arrow', shape: 'a shape', image: 'a picture', copy: 'a copy', sign: 'a sign', frame: 'a board' };

/** Why a thing may not be added to this sign, or null when it may. */
export function addRefusal(d: Doc, kind: string): string | null {
  if (!guarded(d)) return null;
  return `TSRGD does not allow ${WHAT[kind] ?? 'that'} to be added to this sign. Its wording, symbols and layout are set by the Regulations; only the choices in the panel beside the sign are permitted. To add your own, leave TSRGD for this sign. It will then be marked as not a TSRGD sign.`;
}

/** The fields a guarded sign keeps: no lettering of its own, no wording typed over what the table permits. */
export function guardFields(d: Doc, fields: Field[]): Field[] {
  if (!guarded(d)) return fields;
  // The second language is not one of TSRGD's alphabets (it only prescribes Welsh in the same lettering), so its own font stays choosable.
  const own = (f: Field) => f.t === 'pick' && !!f.font && f.label === 'Lettering of the second language';
  const gone = fields.filter((f) => (f.t === 'pick' && f.font && !own(f)) || (f.t === 'text' && f.prop === 'plate') || ('label' in f && /^Stroke/.test(f.label)));
  const keep = fields.filter((f) => !(f.t === 'pick' && f.font && !own(f)) && !(f.t === 'text' && f.prop === 'plate') && !('label' in f && /^Stroke/.test(f.label)));
  if (keep.length === fields.length) return fields;
  return [...keep, { t: 'note', label: gone.some((f) => f.t === 'text') ? 'TSRGD fixes the lettering and the wording on a plate. Choose from the options above.' : 'TSRGD fixes the lettering of this sign, so its font and thickness are not offered.' }, { t: 'action', label: 'Leave TSRGD for this sign', run: leaveStandard }];
}

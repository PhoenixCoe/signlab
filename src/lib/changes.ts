/** Everything that differs from what the standard would draw, each with the way to undo it. */
import { noEdits, type Arm, type Doc } from '@/engine/model';
import { officialFor, wordsOf, blockText } from '@/engine/official';
import { VARIANTS } from '@/engine/variants';
import { unlockedUk } from './guard';
import { editsOf, findItem, isFreeDoc, partName, standardName, typeOf, usesOwn } from './fields';

export interface Change { id: string; text: string; action: string; key?: string; fix: (d: Doc) => Doc }

const named = (d: Doc, key: string) => {
  const { kind, name } = partName(d, key);
  return name || `The ${kind.toLowerCase()}`;
};
const ADDED = { text: 'some text', arrow: 'an arrow', symbol: 'a symbol', shape: 'a shape', sign: 'a sign', copy: 'a copy of a piece', image: 'a picture', frame: 'a board' } as const;

/** Takes the choices of lettering and colour off again. */
function standardLettering(d: Doc): Doc {
  const drop = <T extends Arm>(a: T): T => ({ ...a, font: undefined });
  const u = d.uk, s = d.us;
  if (d.country === 'us') return { ...d, us: { ...s, override: {}, fonts: {}, shields: s.shields.map((v) => ({ ...v, font: undefined })), lines: s.lines.map((v) => ({ ...v, font: undefined })) } };
  return {
    ...d, uk: {
      ...u, override: {}, fonts: {}, rows: u.rows.map(drop), exits: u.exits.map(drop), flag: drop(u.flag),
      junction: { left: drop(u.junction.left), ahead: drop(u.junction.ahead), right: drop(u.junction.right) },
      motorway: { ...u.motorway, arm: drop(u.motorway.arm) }, lanes: { ...u.lanes, exit: drop(u.lanes.exit), ahead: drop(u.lanes.ahead) },
      plate: { ...u.plate, font: undefined }, confirm: { ...u.confirm, dests: u.confirm.dests.map((v) => ({ ...v, font: undefined })) },
      official: { ...u.official, font: undefined, own: '' },
    },
  };
}

export function changes(d: Doc): Change[] {
  if (isFreeDoc(d) || typeOf(d) === 'custom' || unlockedUk(d)) return [];
  const e = editsOf(d);
  const std = d.picture ? 'the library drawing' : standardName(d);
  const Std = std.charAt(0).toUpperCase() + std.slice(1);
  const out: Change[] = [];
  const set = (c: Partial<typeof e>) => (d: Doc): Doc => ({ ...d, edits: { ...noEdits(), ...d.edits, ...c } });
  for (const item of e.added) {
    // Words typed over a piece of a library picture are reported as that piece being replaced.
    const over = item.id.startsWith('t-art-') && e.hidden.includes(item.id.slice(2).replace('-', '.'));
    out.push({
      id: `add-${item.id}`, key: item.id, action: over ? 'Put it back' : 'Remove it',
      text: over ? 'You typed over a piece of the sign.' : `You added ${ADDED[item.kind]}. ${Std} does not put it there.`,
      fix: (d) => {
        const now = editsOf(d);
        return { ...d, edits: { ...now, added: now.added.filter((v) => v.id !== item.id), hidden: over ? now.hidden.filter((k) => `t-${k.replace(/\./g, '-')}` !== item.id) : now.hidden } };
      },
    });
  }
  for (const key of Object.keys(e.moves)) {
    out.push({ id: `move-${key}`, key, action: 'Put it back', text: `${named(d, key)} has been moved from where ${std} puts it.`, fix: (d) => { const moves = { ...editsOf(d).moves }; delete moves[key]; return set({ moves })(d); } });
  }
  for (const key of Object.keys(e.scale ?? {})) {
    out.push({ id: `size-${key}`, key, action: 'Put it back', text: `You resized ${named(d, key)}. ${Std} sets its size.`, fix: (d) => { const scale = { ...editsOf(d).scale }; delete scale[key]; return set({ scale })(d); } });
  }
  for (const key of Object.keys(e.colours ?? {})) {
    out.push({ id: `colour-${key}`, key, action: 'Put it back', text: `You changed the colour of ${named(d, key)}. ${Std} fixes the colours of its signs.`, fix: (d) => { const colours = { ...(editsOf(d).colours ?? {}) }; delete colours[key]; return set({ colours })(d); } });
  }
  for (const key of e.hidden) {
    if (e.added.some((v) => v.id === `t-${key.replace(/\./g, '-')}`)) continue;
    out.push({ id: `hide-${key}`, key, action: 'Restore it', text: `${named(d, key)} has been taken off the sign.`, fix: (d) => set({ hidden: editsOf(d).hidden.filter((k) => k !== key) })(d) });
  }
  for (const key of Object.keys(e.stroke)) {
    if (!(e.stroke[key].w > 0)) continue;
    out.push({ id: `stroke-${key}`, key, action: 'Put it back', text: `You thickened the lettering of ${named(d, key)}. ${Std} fixes how thick letters are.`, fix: (d) => { const stroke = { ...editsOf(d).stroke }; delete stroke[key]; return set({ stroke })(d); } });
  }
  for (const item of e.added.filter((v) => v.kind === 'text' && v.strokeW > 0)) {
    out.push({ id: `stroke-${item.id}`, key: item.id, action: 'Put it back', text: `You thickened the lettering of ${item.text.split('\n')[0] || 'your text'}.`, fix: (d) => (findItem(d, item.id) ? { ...d, edits: { ...editsOf(d), added: editsOf(d).added.map((v) => (v.id === item.id ? { ...v, strokeW: 0, stroke: '' } : v)) } } : d) });
  }
  if (!d.picture && d.country === 'uk' && d.uk.type === 'official' && d.uk.official.own.trim()) {
    out.push({ id: 'wording', key: 'official.plate', action: 'Put it back', text: `You wrote your own plate wording. ${Std} only permits the wordings in its schedules.`, fix: (d) => ({ ...d, uk: { ...d.uk, official: { ...d.uk.official, own: '' } } }) });
  }
  if (!d.picture && d.country === 'uk' && d.uk.type === 'official') {
    const blocks = wordsOf(officialFor(d.uk.official).id);
    const rule = VARIANTS[officialFor(d.uk.official).code];
    for (const [i, text] of Object.entries(d.uk.official.words ?? {})) {
      if (blocks[+i]?.ph !== undefined) continue; // a place name is the sign's own to fill in
      const was = blocks[+i] ? blockText(blocks[+i]!).replace(/\n/g, ' / ') : 'the wording';
      out.push({
        id: `words-${i}`, key: `words.${i}`, action: 'Put it back',
        text: `You changed “${was}” to “${text.replace(/\n/g, ' / ')}”. ${rule ? (rule.words ? `${Std} permits this on this sign: ${rule.allowed.join('; ')}.` : `${Std} does not let this sign's words vary.`) : `${Std} only lets a sign's words vary where its table entry says so.`}`,
        fix: (d) => { const words = { ...(d.uk.official.words ?? {}) }; delete words[i]; return { ...d, uk: { ...d.uk, official: { ...d.uk.official, words } } }; },
      });
    }
  }
  if (!d.picture && d.country === 'uk' && d.uk.type === 'official') {
    const blocks = wordsOf(officialFor(d.uk.official).id);
    for (const i of Object.keys(d.uk.official.align ?? {})) {
      if (blocks[+i]?.ph !== undefined) continue;
      const was = blocks[+i] ? blockText(blocks[+i]!).replace(/\n/g, ' / ') : 'the wording';
      out.push({
        id: `line-${i}`, key: `words.${i}`, action: 'Put it back',
        text: `You moved “${was}” to the ${{ l: 'left', c: 'middle', r: 'right' }[d.uk.official.align![i]]} of its place. ${Std} draws it where the schedule shows it.`,
        fix: (d) => { const align = { ...(d.uk.official.align ?? {}) }; delete align[i]; return { ...d, uk: { ...d.uk, official: { ...d.uk.official, align } } }; },
      });
    }
  }
  if (!d.picture && usesOwn({ ...d, uk: { ...d.uk, official: { ...d.uk.official, own: '', words: undefined, align: undefined } } })) out.push({ id: 'lettering', action: 'Put it back', text: `You chose your own lettering. ${Std} sets the alphabet for each sign.`, fix: standardLettering });
  return out;
}

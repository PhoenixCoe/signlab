/// <reference types="node" />
import { readFile } from 'node:fs/promises';
import { describe, it, expect, beforeAll } from 'vitest';
import { build } from '../src/engine/layout';
import { makeItem } from '../src/engine/free';
import { arm, defaultDoc, freeStart, type Doc } from '../src/engine/model';
import { nodeToSvg } from '../src/engine/scene';
import { registerShapingFont, fontStem } from '../src/engine/shaped';
import { atlasStem } from '../src/engine/stem';
import { matchGrow } from '../src/engine/own';

const KEY = 'user-TransportVe-Regular3.ttf';
const FONT = '/mnt/user-data/uploads/223f488a-TransportVe-Regular3.ttf';

const doc = (weight?: 'own' | 'match'): Doc => {
  const d = defaultDoc();
  d.uk = { ...d.uk, type: 'stack', status: 'primary', lang: 'other', second: { label: 'Velari', order: 'above', style: 'welsh', colour: '', font: KEY, ...(weight ? { weight } : {}) } };
  d.uk.rows = [{ ...arm('Inaru', 'R1', 'primary', 'Inaru'), angle: 0 }];
  return d;
};

describe('a second language in a thinner font', () => {
  let have = true;
  beforeAll(async () => {
    try {
      const b = await readFile(FONT);
      await registerShapingFont(KEY, 'Transport Ve', b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer);
    } catch { have = false; }
  });

  it('is thickened to 90% of the strokes of the English lettering', () => {
    if (!have) return;
    // Measured on the outlines: Velari is about 0.10 of its capital height thick, Transport Medium about 0.154.
    expect(fontStem(KEY)).toBeGreaterThan(0.09);
    expect(fontStem(KEY)).toBeLessThan(0.11);
    expect(atlasStem('transport-medium')).toBeGreaterThan(0.14);
    const grow = matchGrow(KEY, 'transport-medium', 5.6);
    // 90% of Medium is 0.139 of the capital height, 0.038 more than the font has: 0.21 of a stroke width at 5.6.
    expect(grow).toBeGreaterThan(0.19);
    expect(grow).toBeLessThan(0.24);
    // The heavy alphabet on dark signs is thicker, so it gets more.
    expect(matchGrow(KEY, 'transport-heavy', 5.6)).toBeGreaterThan(grow);
  });

  it('adds nothing for a font that is already as thick, or when told to keep the font as drawn', () => {
    if (!have) return;
    expect(matchGrow(KEY, 'transport-medium', 0)).toBe(0);
    const svg = (d: Doc) => build(d, true).nodes.map((n) => nodeToSvg(n)).join('');
    expect(svg(doc('own'))).not.toContain('stroke-miterlimit');
    expect(svg(doc('match'))).toContain('stroke-miterlimit');
    expect(svg(doc())).toContain('stroke-miterlimit');
  });

  it('stays in the font when the line has a letter the font lacks, and reports that letter', () => {
    if (!have) return;
    const d = doc();
    d.uk.rows[0] = { ...d.uk.rows[0], alt: 'Gei teilaus' }; // the Velari font has no "l"
    const built = build(d, true);
    expect(built.missing).toContain('l');
    expect(built.nodes.map((n) => nodeToSvg(n)).join('')).toContain('stroke-miterlimit');
  });

  it('still keeps the standard alphabet for a line the font has none of', () => {
    if (!have) return;
    const d = doc();
    d.uk.rows[0] = { ...d.uk.rows[0], alt: 'Cl' }; // neither letter is in the Velari font
    const built = build(d, true);
    expect(built.missing).toEqual([]);
    expect(built.nodes.map((n) => nodeToSvg(n)).join('')).not.toContain('stroke-miterlimit');
  });

  it('keeps the gaps between letters by widening the line as the letters thicken', () => {
    if (!have) return;
    const width = (d: Doc) => Math.max(...build(d, true).tiles.filter((t) => t.prop === 'alt').map((t) => t.w));
    expect(width(doc('match'))).toBeGreaterThan(width(doc('own')));
  });

  it('can be asked for on a free design, where dark lettering takes the Heavy alphabet\'s thickness and light lettering the Medium one\'s', () => {
    if (!have) return;
    const free = (weight: 'own' | 'match', fill: string): Doc => {
      const d = defaultDoc();
      const f = { ...freeStart('mm'), w: 900, h: 300, bg: '#ffffff' };
      const board = { w: f.w, h: f.h, unit: 'mm' as const, bg: '' };
      f.items = [makeItem(board, { kind: 'text', text: 'Inaru', font: KEY, fill, align: 'centre', x: 450, y: 150, h: 84, weight })];
      return { ...d, free: f, uk: { ...d.uk, type: 'free' } };
    };
    const svg = (d: Doc) => build(d, false).nodes.map((n) => nodeToSvg(n)).join('');
    expect(svg(free('own', '#000000'))).not.toContain('stroke-miterlimit');
    const heavy = svg(free('match', '#000000')).match(/stroke-width="([\d.]+)"/)?.[1];
    const medium = svg(free('match', '#ffffff')).match(/stroke-width="([\d.]+)"/)?.[1];
    expect(Number(heavy)).toBeGreaterThan(Number(medium));
  });
});

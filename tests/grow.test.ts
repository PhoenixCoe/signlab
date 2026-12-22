import { describe, expect, it } from 'vitest';
import { boundsOf } from '@/engine/parts';
import { stretchBoard } from '@/engine/grow';
import type { Node } from '@/engine/scene';

describe('a library drawing grows by stretching its own board', () => {
  it('keeps the border thickness and widens the straight runs', () => {
    const rr = (x: number, y: number, w: number, h: number, r: number) => `M${x + r} ${y}H${x + w - r}Q${x + w} ${y} ${x + w} ${y + r}V${y + h - r}Q${x + w} ${y + h} ${x + w - r} ${y + h}H${x + r}Q${x} ${y + h} ${x} ${y + h - r}V${y + r}Q${x} ${y} ${x + r} ${y}Z`;
    const nodes: Node[] = [
      { k: 'path', d: rr(0, 0, 100, 100, 10), fill: '#000' },
      { k: 'path', d: rr(5, 5, 90, 90, 5), fill: '#fff' },
      { k: 'path', d: 'M40 40H60V60H40Z', fill: '#f00' },
    ];
    const out = stretchBoard(nodes, { l: 0, t: 0, r: 50, b: 20 })!;
    expect(boundsOf([out[0]])).toEqual({ x: 0, y: 0, w: 150, h: 120 });
    expect(boundsOf([out[1]])).toEqual({ x: 5, y: 5, w: 140, h: 110 });
    expect(boundsOf([out[2]])).toEqual({ x: 40, y: 40, w: 20, h: 20 });
  });
  it('leaves a round sign alone', () => {
    const c: Node[] = [{ k: 'path', d: 'M50 0C78 0 100 22 100 50C100 78 78 100 50 100C22 100 0 78 0 50C0 22 22 0 50 0Z', fill: '#c00' }];
    expect(stretchBoard(c, { l: 10, t: 10, r: 10, b: 10 })).toBeNull();
  });
});

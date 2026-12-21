/// <reference types="node" />
import { readFile } from 'node:fs/promises';
import { loadShipped } from '../src/engine/builtin';

await loadShipped(async (file) => {
  const b = await readFile(new URL(`../public/fonts/${file}`, import.meta.url));
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
});

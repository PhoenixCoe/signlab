/**
 * Unpacks WOFF2 away from the page. The unpacker builds code as it starts up, which the page's
 * security policy forbids; a worker has no page and nothing of the person's to reach.
 */
import decompress from 'woff2-encoder/decompress';

const scope = self as unknown as { onmessage: (e: MessageEvent) => void; postMessage: (m: unknown) => void };
scope.onmessage = async (e: MessageEvent<{ id: number; data: Uint8Array }>) => {
  try { scope.postMessage({ id: e.data.id, out: await decompress(e.data.data) }); }
  catch { scope.postMessage({ id: e.data.id, error: 'This WOFF2 file could not be unpacked.' }); }
};

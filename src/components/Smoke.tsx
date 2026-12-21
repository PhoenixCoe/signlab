'use client';
import { useEffect, useState } from 'react';
import { build } from '@/engine/layout';
import { defaultDoc } from '@/engine/model';
import { loadArtwork } from '@/engine/official';
import { sceneToSvg } from '@/engine/scene';
import { loadBundled } from '@/fontStore';
import { loadSignFonts } from '@/lib/fonts';

export default function Smoke() {
  const [out, setOut] = useState<string[]>([]);
  useEffect(() => {
    void (async () => {
      await loadSignFonts();
      await loadArtwork(['545']);
      await Promise.all(['noto-latin', 'noto-arabic', 'noto-sc', 'noto-cyrillic'].map(loadBundled));
      const doc = defaultDoc();
      const a = sceneToSvg(build(doc, true));
      doc.uk.type = 'custom';
      const b = sceneToSvg(build(doc, true));
      setOut([a, b]);
    })().catch((e) => setOut([String(e)]));
  }, []);
  return <div>{out.map((s, i) => <div key={i} style={{ width: 600 }} dangerouslySetInnerHTML={{ __html: s }} />)}</div>;
}

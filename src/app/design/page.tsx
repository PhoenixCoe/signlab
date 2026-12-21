'use client';
import dynamic from 'next/dynamic';
import { useSearchParams } from 'next/navigation';
import { Suspense } from 'react';

// The editor draws with fonts and shaping that only exist in a browser.
const Editor = dynamic(() => import('@/components/editor/Editor').then((m) => m.Editor), { ssr: false });

function At() {
  const id = useSearchParams().get('id') ?? '';
  return <Editor key={id} id={id} />;
}
export default function Design() {
  return <Suspense fallback={null}><At /></Suspense>;
}

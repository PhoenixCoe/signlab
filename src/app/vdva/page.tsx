'use client';
import dynamic from 'next/dynamic';
import { Suspense } from 'react';

const VdvaPage = dynamic(() => import('@/components/VdvaPage'), { ssr: false });

export default function Page() {
  return <Suspense><VdvaPage /></Suspense>;
}

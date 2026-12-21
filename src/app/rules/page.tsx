'use client';
import dynamic from 'next/dynamic';
import { Suspense } from 'react';

// What is shown comes from this browser, so it is drawn here and not ahead of time.
const RulesPage = dynamic(() => import('@/components/RulesPage'), { ssr: false });

export default function Page() {
  return <Suspense><RulesPage /></Suspense>;
}

'use client';
import dynamic from 'next/dynamic';

const Smoke = dynamic(() => import('@/components/Smoke'), { ssr: false });
export default function Page() { return <Smoke />; }

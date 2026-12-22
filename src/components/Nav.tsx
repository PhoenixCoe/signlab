'use client';
import Link from 'next/link';
import { useEffect, useRef, type ReactNode } from 'react';
import { useAccount } from '@/lib/account';
import { ACCOUNTS, cloudOn, signOutHere, startSignIn, type Who } from '@/lib/cloud';

interface Btn extends HTMLButtonElement { refresh?: () => void }
interface PmcAcct { mount: (el: HTMLElement, get: () => unknown) => Btn | undefined }

/** The PMC ID account menu. It draws its own button inside this box. */
function Account({ who }: { who: Who | null }) {
  const box = useRef<HTMLSpanElement>(null);
  const btn = useRef<Btn | null>(null);
  const live = useRef(who);
  live.current = who;
  useEffect(() => {
    let t: ReturnType<typeof setInterval> | undefined;
    const go = () => {
      const w = window as unknown as { PmcAccount?: PmcAcct };
      if (!w.PmcAccount || !box.current) return false;
      btn.current = w.PmcAccount.mount(box.current, () => ({
        user: live.current ? { name: live.current.name, email: live.current.email, img: live.current.image || undefined } : null,
        manage: `${ACCOUNTS}/info/?from=signlab`, addAccount: `${ACCOUNTS}/add/?from=signlab`,
        onSignIn: cloudOn ? () => startSignIn() : undefined,
        onSignOut: () => signOutHere(),
      })) ?? btn.current;
      return true;
    };
    if (!go()) t = setInterval(() => { if (go()) clearInterval(t); }, 60);
    return () => clearInterval(t);
  }, []);
  useEffect(() => btn.current?.refresh?.(), [who]);
  return <span className="me" ref={box} />;
}

export type Tab = 'home' | 'library' | 'rules' | '';
const TABS: [Tab, string, string][] = [['home', '/', 'Home'], ['library', '/library/', 'Library'], ['rules', '/rules/', 'Rules']];

export function Nav({ active, children, tabbar = true }: { active: Tab; children?: ReactNode; tabbar?: boolean }) {
  const { who } = useAccount();
  return (
    <>
      <header className="nav">
        <Link href="/" className="logo" aria-label="SignLab home">SignLab</Link>
        <nav className="tabs" aria-label="Pages">
          {TABS.map(([k, href, text]) => <Link key={k} href={href} className={k === active ? 'on' : ''} aria-current={k === active ? 'page' : undefined}>{text}</Link>)}
        </nav>
        {children}
        <Account who={who} />
      </header>
      {tabbar && (
        <nav className="tabbar" aria-label="Pages">
          {TABS.map(([k, href, text]) => <Link key={k} href={href} className={k === active ? 'on' : ''}>{text}</Link>)}
        </nav>
      )}
    </>
  );
}

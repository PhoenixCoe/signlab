'use client';
import Link from 'next/link';
import { useEffect, useRef, type ReactNode } from 'react';
import { useAccount } from '@/lib/account';
import { ACCOUNTS, cloudOn, signOutHere, startSignIn, type Who } from '@/lib/cloud';

/** The PMC mark, drawn as outlines so that nothing waits for a font. */
const MARK = [
"M1264.16 741.211L1516.85 3.66211H1741.7V1190.81H1742.03V1281.33H2527.92V1453.42H1569.94V1190.81H1570.31V395.508L1285.4 1192.38L1263.43 1251.96L1241.46 1192.38L958.008 409.424V1192.38H957.979V1453.42H0V1281.33H785.889V3.66211H1012.94L1264.16 741.211Z",
"M2221.44 0C2227.29 0 2233.4 0.244141 2239.75 0.732422C2256.84 0.732422 2274.66 1.70898 2293.21 3.66211C2423.1 26.6113 2516.11 118.652 2572.27 279.785L2581.05 323.73L2419.19 367.676C2387.94 279.297 2348.63 220.947 2301.27 192.627C2254.39 163.818 2205.08 163.086 2153.32 190.43C2109.38 217.773 2076.9 259.033 2055.91 314.209C2035.4 368.896 2025.15 458.008 2025.15 581.543C2020.26 659.668 2025.63 737.793 2041.26 815.918C2056.88 894.043 2084.47 949.219 2124.02 981.445C2164.06 1013.18 2216.55 1022.22 2281.49 1008.54C2340.58 985.596 2386.23 926.27 2418.46 830.566L2581.05 878.174C2556.15 977.783 2503.17 1064.94 2422.12 1139.65C2369.87 1177.73 2305.91 1196.78 2230.22 1196.78C2220.95 1197.75 2211.91 1198.24 2203.12 1198.24H2189.21C2073.97 1192.87 1984.86 1129.15 1921.88 1007.08C1876.46 929.443 1852.05 791.504 1848.63 593.262C1848.14 580.078 1847.9 566.895 1847.9 553.711C1848.88 384.766 1875.24 256.104 1927 167.725C1976.81 91.5527 2034.42 43.2129 2099.85 22.7051C2137.94 7.56836 2178.47 0 2221.44 0Z",
"M292.969 4.39453C387.695 4.39453 466.309 27.5879 528.809 73.9746C627.93 146.729 682.861 242.432 693.604 361.084C695.557 382.568 696.533 403.32 696.533 423.34C696.533 528.32 669.678 611.328 615.967 672.363C540.283 766.602 434.57 819.336 298.828 830.566H174.316V1191.65H0.732422L0 4.39453H292.969ZM437.988 220.459C387.695 181.885 336.426 165.283 284.18 170.654H175.049V656.25H292.236C366.943 657.227 426.758 629.15 471.68 572.021C517.09 514.893 534.912 451.172 525.146 380.859C517.334 312.012 488.281 258.545 437.988 220.459Z",
];
export function Mark() {
  return <svg className="mark" viewBox="0 0 2582 1454" aria-hidden="true" fill="currentColor">{MARK.map((d, i) => <path key={i} d={d} />)}</svg>;
}

interface Btn extends HTMLButtonElement { refresh?: () => void }
interface PmcAcct { mount: (el: HTMLElement, get: () => unknown) => Btn | undefined }

/** The PMC account menu: the same file every PMC app uses. It draws its own button inside this box. */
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

/** The By PMC apps button: the same file every PMC app uses. It draws its own button inside this box. */
function By() {
  const box = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    let t: ReturnType<typeof setInterval> | undefined;
    const go = () => {
      const w = window as unknown as { PmcBy?: { mount: (el: HTMLElement) => unknown } };
      if (!w.PmcBy || !box.current) return false;
      if (!box.current.firstChild) w.PmcBy.mount(box.current);
      return true;
    };
    if (!go()) t = setInterval(() => { if (go()) clearInterval(t); }, 60);
    return () => clearInterval(t);
  }, []);
  return <span className="by" ref={box} />;
}

export type Tab = 'home' | 'library' | 'rules' | '';
const TABS: [Tab, string, string][] = [['home', '/', 'Home'], ['library', '/library/', 'Library'], ['rules', '/rules/', 'Rules']];

export function Nav({ active, children, tabbar = true }: { active: Tab; children?: ReactNode; tabbar?: boolean }) {
  const { who } = useAccount();
  return (
    <>
      <header className="nav">
        <Link href="/" className="logo" aria-label="PMC SignLab home"><Mark />SignLab</Link>
        <nav className="tabs" aria-label="Pages">
          {TABS.map(([k, href, text]) => <Link key={k} href={href} className={k === active ? 'on' : ''} aria-current={k === active ? 'page' : undefined}>{text}</Link>)}
        </nav>
        {children}
        <By />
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

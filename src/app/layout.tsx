import type { Metadata, Viewport } from 'next';
import Script from 'next/script';
import './globals.css';

export const metadata: Metadata = {
  title: 'PMC SignLab',
  description: 'Design UK and US road signs.',
  icons: { icon: '/favicon.svg' },
  referrer: 'no-referrer',
};
export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#171717' };

const cloud = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? '').trim().replace(/\/+$/, '');
const policy = [
  "default-src 'self'", "script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'", "style-src 'self' 'unsafe-inline'", "img-src 'self' data: blob:", "font-src 'self' data:",
  `connect-src 'self' data:${/^https?:\/\/[a-z0-9.:-]+$/i.test(cloud) ? ` ${cloud}` : ''}`, "base-uri 'none'", "form-action 'self'", "object-src 'none'",
].join('; ');

export default function Root({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-GB" data-lead="cream">
      <head>{process.env.NODE_ENV === 'production' && <meta httpEquiv="Content-Security-Policy" content={policy} />}</head>
      <body>
        {children}
        <Script src="/js/pmc-account.js" strategy="afterInteractive" />
        <Script src="/js/pmc-by.js" strategy="afterInteractive" />
        <Script src="/js/toggles.js" strategy="afterInteractive" />
      </body>
    </html>
  );
}

// Root layout for /tip and /claim only. Link in and out with a plain <a>, so the browser loads the whole page and applies the strict policy.
import type { Viewport } from 'next';
import type { ReactNode } from 'react';
import { fonts } from '../../ui/fonts';
import '../../ui/base.css';
import './private.css';

export const dynamic = 'force-dynamic'; // The nonce changes on every request, so this page can't be stored.
export const viewport: Viewport = { width: 'device-width', initialScale: 1, colorScheme: 'light', themeColor: '#0a0b10' };

// Next.js puts its own scripts ahead of anything written inside <head>. Setting the head's HTML directly is what puts the leak guard first.
const guardFirst = { __html: '<script src="/guard.js"></script>' };

export default function PrivateLayout({ children }: { children: ReactNode }) {
  return <html lang="en" className={fonts}><head dangerouslySetInnerHTML={guardFirst} /><body>{children}</body></html>;
}

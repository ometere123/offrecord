// Root layout for /tip and /claim only. Link in and out with a plain <a>, so the browser loads the whole page and applies the strict policy.
import type { ReactNode } from 'react';

export const dynamic = 'force-dynamic'; // The nonce changes on every request, so this page can't be stored.

// Next.js puts its own scripts ahead of anything written inside <head>. Setting the head's HTML directly is what puts the leak guard first.
const guardFirst = { __html: '<script src="/guard.js"></script>' };

export default function PrivateLayout({ children }: { children: ReactNode }) {
  return <html lang="en"><head dangerouslySetInnerHTML={guardFirst} /><body>{children}</body></html>;
}

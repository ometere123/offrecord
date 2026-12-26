import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = { title: 'Offrecord' };

export default function PublicLayout({ children }: { children: ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}

import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { fonts } from '../../ui/fonts';
import '../../ui/base.css';
import './public.css';

export const metadata: Metadata = { title: 'Offrecord: get paid without giving a name', description: 'Companies lock a reward in public. You send what you know, sealed. You get paid without giving a name.' };
export const viewport: Viewport = { width: 'device-width', initialScale: 1, colorScheme: 'light', themeColor: '#0a0b10' };

export default function PublicLayout({ children }: { children: ReactNode }) { return <html lang="en" className={fonts}><body>{children}</body></html>; }

import type { Metadata, Viewport } from 'next';
import { fonts } from '../ui/fonts';
import { Frame } from '../ui/frame';
import '../ui/base.css';

export const metadata: Metadata = { title: 'Not found | Offrecord' };
export const viewport: Viewport = { width: 'device-width', initialScale: 1, colorScheme: 'light', themeColor: '#0a0b10' };
export default function NotFound() { return <html lang="en" className={fonts}><body><Frame><div className="wrap narrow head"><h1>There is no page here.</h1><p className="lead">Check the address, or start from the home page.</p><p className="row last-sheet"><a className="button" href="/">Go to the home page</a></p></div></Frame></body></html>; }

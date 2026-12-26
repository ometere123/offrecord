import type { Metadata } from 'next';
import { PrivateLine } from './private-line';
import './tip.css';

export const metadata: Metadata = { title: 'Send a tip | Offrecord' };

export default function Tip() {
  return (
    <main>
      <h1>Send a tip</h1>
      <p><strong>Test build. Nothing you write here is sent.</strong></p>
      <h2>Before you write</h2>
      <p>Leave out details only you would know. Don’t use a work device or work Wi-Fi. For more cover, open this page in Tor or behind a VPN, because loading it shows your internet address to our host, Vercel.</p>
      <PrivateLine />
    </main>
  );
}

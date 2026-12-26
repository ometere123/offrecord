// The same nav and footer on every page. Plain links only: they work without JavaScript, nothing is fetched ahead, and /tip and /claim load whole, with their own strict policy.
import type { ReactNode } from 'react';
import { sourceAt, LIVE } from '../settings';

const LINKS = [['/tip', 'Send a tip'], ['/claim', 'Claim'], ['/desk', 'For companies'], ['/trace', 'Trace'], ['/proof', 'Proof'], ['/judges', 'For judges']] as const;
const TRY = '/tip?line=practice';

export function Frame({ here, children }: { here?: string; children: ReactNode }) {
  const links = LINKS.map(([to, name]) => <a key={to} href={to} aria-current={here === to ? 'page' : undefined}>{name}</a>);
  return (
    <>
      <a className="skip" href="#main">Skip to the page</a>
      <header className="nav"><div className="wrap">
        <a className="brand" href="/" aria-label="Offrecord, home"><i aria-hidden="true" />Offrecord</a>
        {!LIVE && <span className="net">Testnet</span>}
        <nav className="links" aria-label="Main">{links}</nav>
        <a className="button small try" href={TRY}>Try it free</a>
        <details className="menu"><summary>Menu</summary><nav aria-label="Menu">{links}<a className="button" href={TRY}>Try it free</a></nav></details>
      </div></header>
      <main id="main" tabIndex={-1}>{children}</main>
      <footer className="foot"><div className="wrap">
        <div className="foot-about"><p className="brand"><i aria-hidden="true" />Offrecord</p><p>A company pays a reward to someone it can never name.</p><p className="warn">Hackathon build. Not audited. Do not use it for a tip that could put you in danger.</p></div>
        <nav aria-label="Use it"><h2>Use it</h2><a href="/tip">Send a tip</a><a href="/claim">Claim</a><a href="/desk">For companies</a></nav>
        <nav aria-label="Check it"><h2>Check it</h2><a href="/trace">Trace</a><a href="/proof">Proof</a><a href="/judges">For judges</a></nav>
        <nav aria-label="Code"><h2>Code</h2><a href={sourceAt()} rel="noreferrer">GitHub</a></nav>
      </div></footer>
    </>
  );
}

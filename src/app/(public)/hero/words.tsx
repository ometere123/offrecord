// The PRD's exact words, shared by the three hero designs.
import { Start } from './start';

export const ON = 'The reward is on the record.';
export const OFF = 'You’re off it.';
export const LINE = 'Companies lock a reward in public. You send what you know, sealed. You get paid without giving a name.';

// Plain links, because /tip has to load as a whole new page to get its strict policy.
export const Buttons = ({ className }: { className: string }) => <p className={className}><a className="first" href="/tip?line=practice">Try it free (4 minutes)</a><a className="second" href="/trace">Follow a real payout</a></p>;
export const Three = ({ className }: { className: string }) => <ul className={className}><li>Locked first.</li><li>Sealed in your browser.</li><li>No name required.</li></ul>;
export const Top = ({ className }: { className: string }) => <header className={className}><a className="brand" href="/"><i aria-hidden="true" />Offrecord</a><a className="tip" href="/tip">Send a tip</a></header>;
export const Foot = ({ className }: { className: string }) => <footer className={className}><p>Hackathon build. Not audited. Do not use it for a tip that could put you in danger.</p></footer>;

const Done = () => <><span className="unseen">Yes</span><i className="tick" aria-hidden="true" /></>;
/** The record card as real text. It says "Example" until a real payout exists. */
export const Record = ({ className }: { className: string }) => (
  <dl className={className} aria-label="Example record">
    <div className="case"><dt>Case 2</dt><dd><span className="example">Example</span></dd></div>
    <div><dt>Reward</dt><dd>5.00 USDT</dd></div>
    <div><dt>Locked</dt><dd><Done /></dd></div>
    <div><dt>Approved</dt><dd><Done /></dd></div>
    <div><dt>Released</dt><dd><Done /></dd></div>
    <div className="payee"><dt>Paid to</dt><dd><span className="unseen">The name is blacked out</span><i className="bar" aria-hidden="true" /></dd></div>
  </dl>
);
export const RECORD_ALT = 'Example record on a desk, under a lamp. Case 2. Reward 5.00 USDT. Locked. Approved. Released. Paid to: a black bar covers the name.';

/** One picture, two crops: tall for phones, wide for everything else. All of them are our own renders, see /design. */
export const Shot = ({ name, alt }: { name: string; alt: string }) => {
  const tall = '(max-width: 899px), (orientation: portrait)';
  return (
    <picture>
      <source media={tall} type="image/avif" srcSet={`/img/${name}-tall.avif`} /><source media={tall} srcSet={`/img/${name}-tall.webp`} /><source type="image/avif" srcSet={`/img/${name}-wide.avif`} />
      <img src={`/img/${name}-wide.webp`} alt={alt} fetchPriority="high" />
    </picture>
  );
};
export { Start };

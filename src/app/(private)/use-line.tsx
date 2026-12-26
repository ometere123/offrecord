'use client';
// The private line, as the visitor sees it. Nym's code is downloaded only after the button is pressed.
import { useEffect, useRef, useState } from 'react';
import { wipe } from '../../net/storage';

export type Calls = typeof import('../../net/calls');
type Net = typeof import('../../net/net');
export type LineState = 'preparing' | 'broken' | 'closed' | 'opening' | 'open' | 'failed' | 'finished';
export const FAILED = 'The private line did not open. Nothing was sent. Try again.';
export const BLOCKED = 'This network may be blocking the private line. Try a different network, such as home Wi-Fi or mobile data, or turn on a VPN.'; // The same words as in net.ts.

export function useLine(opened: (calls: Calls) => void) {
  const [state, setState] = useState<LineState>('preparing'), [words, setWords] = useState(''), [tries, setTries] = useState<string[]>([]);
  const net = useRef<Net | null>(null), calls = useRef<Calls | null>(null), address = useRef(''), over = useRef(false);

  useEffect(() => { // A line left behind by a crash is cleaned up before anything else.
    void wipe().catch(() => {}).then(() => { const guard = (window as unknown as { leakGuard?: { scriptsBefore: number } }).leakGuard; if (guard) setState('closed'); else { setState('broken'); setWords('This page did not load fully. Reload it.'); } });
  }, []);

  const isOpenNow = () => { setState('open'); setWords(address.current ? `Private line open. Websites now see ${address.current}, not your address.` : 'Private line open.'); };
  async function open() {
    if (state === 'opening' || state === 'open') return;
    setState('opening'); setTries([]); over.current = false; address.current = ''; setWords('First time only: about 5 MB. This usually takes 20 to 60 seconds. You can start writing.');
    let n: Net; try { n = net.current ??= await import('../../net/net'); calls.current ??= await import('../../net/calls'); } catch { setState('failed'); setWords(`${FAILED} Part of the page did not download.`); return; }
    n.onChange(() => {
      if (over.current) return; const last = n.attempts.at(-1); setTries(n.attempts.filter((a) => a !== last || !/^connect/.test(a.text) || a.open).map((a) => `Attempt ${a.n} of ${n.ATTEMPTS}: ${a.text}`));
      if (last?.open) isOpenNow(); else { setState('opening'); setWords(`${address.current ? 'The private line dropped. Opening a new one.' : 'Opening a private line.'} Attempt ${n.attempts.length} of ${n.ATTEMPTS}. This can take a minute. Keep this page open. You can keep writing.`); }
      if (n.attempts.length === n.ATTEMPTS && last && !last.open && !/^connect(ing$|ed in .*waiting)/.test(last.text)) { setState('failed'); setWords(last.text.includes(BLOCKED) ? `${FAILED} ${BLOCKED}` : FAILED); }
    });
    try {
      if (!(await n.openLine())) return; // The words are already on the screen.
      opened(calls.current!); address.current = await n.outsideAddress(); if (!over.current && n.isOpen()) isOpenNow();
    } catch (e) { setState('failed'); setWords(`${FAILED} (${n.tidy(e)})`); }
  }
  /** Ends the line and deletes what Nym wrote. */
  async function finish() { over.current = true; const w = await net.current?.closeLine(); setState('finished'); setTries([]); setWords(w?.stuck ? 'The private line is closed, but this browser would not delete Nym’s keys. Clear this site’s data in your browser settings.' : 'The private line is closed. Nothing was saved here.'); }
  return { state, words, tries, open, finish, calls };
}

export function LinePanel({ line }: { line: ReturnType<typeof useLine> }) {
  const { state, words, tries, open } = line, busy = state === 'opening' || state === 'preparing';
  return (
    <section className="sheet night-sheet line" data-line={state} aria-labelledby="line-title">
      <h2 id="line-title">{state === 'open' ? 'Your private line' : 'Open a private line'}</h2>
      <p className="hint">It hides your internet address from us, from the company and from BNB Chain. It uses the Nym network.</p>
      {state !== 'open' && state !== 'finished' && <p><button type="button" onClick={open} disabled={busy || state === 'broken'}>{state === 'opening' ? 'Opening…' : 'Open a private line'}</button></p>}
      <p role="status" className={state === 'open' ? 'line-open' : undefined}>{words}</p>
      {state !== 'open' && tries.length > 0 && <ul className="tries">{tries.map((t) => <li key={t.slice(0, 12)}>{t}</li>)}</ul>}
      <noscript><p className="note">Sending and claiming need JavaScript, because your tip is sealed on your own device.</p></noscript>
    </section>
  );
}

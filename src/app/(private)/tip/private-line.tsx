'use client';
// Test build of the private line. Opens it, tests it, closes it and reports. Nym's code is fetched only after the button is pressed.
import { useEffect, useRef, useState } from 'react';
import { leftovers, wipe } from '../../../net/storage';

type Line = typeof import('../../../net/line');
type Result = 'PASS' | 'FAIL' | 'UNCLEAR' | 'INFO';
const MAINNET = [['BNB Chain server A', 'https://bsc-dataseed.bnbchain.org'], ['BNB Chain server B', 'https://bsc-rpc.publicnode.com']] as const;
const TESTNET = [['BNB testnet server A', 'https://bsc-testnet-dataseed.bnbchain.org'], ['BNB testnet server B', 'https://bsc-testnet-rpc.publicnode.com']] as const;
const STEPS = 10; // Six requests through the line, three direct calls, then closing the line and checking storage.
const FAILED = 'The private line did not open. Nothing was sent. Try again.';
const BLOCKED = 'This network may be blocking the private line. Try a different network, such as home Wi-Fi or mobile data, or turn on a VPN.'; // The same words as in line.ts.
const chainQuestion = '{"jsonrpc":"2.0","id":1,"method":"eth_chainId","params":[]}';

function device() {
  const ua = navigator.userAgent, ios = /iPhone|iPad/.test(ua);
  return `${ios ? 'iPhone or iPad' : /Android/.test(ua) ? 'Android' : 'Computer'}, ${ua.match(/(?:CriOS|Chrome|Firefox|FxiOS)\/\d+/)?.[0].replace('CriOS', 'Chrome') ?? 'other browser'}${ios ? " (runs on Safari's engine)" : ''}`;
}

/** Everything the results box shows. The box is plain text, so it can be copied into a message. */
function report() {
  const blank = (): [string, string][] => [['Private line', 'not tested'], ['Gateway port', 'not tested'], ['BNB Chain server A through Nym', 'not tested'], ['BNB Chain server B through Nym', 'not tested'], ['Our test endpoint through Nym', 'not tested'], ['Direct calls, leak guard', 'not tested'], ['Direct calls, browser policy', 'not tested'], ['Left in browser storage', 'not tested'], ['Problem', 'none']];
  const facts = new Map(blank()), details: string[] = [], tries: string[][] = []; let status = 'no test yet';
  return {
    note: (key: string, value: string) => { facts.set(key, value); },
    problem: (text: string) => { const was = facts.get('Problem'); facts.set('Problem', was === 'none' ? text : `${was} | ${text}`); },
    say: (result: Result, text: string) => { details.push(`${result}: ${text}`); },
    status: (text: string) => { status = text; },
    /** Starts a clean set of results. What earlier tries did stays in the box. */
    begin: () => { for (const [k, v] of blank()) if (k !== 'Left in browser storage') facts.set(k, v); tries.push([]); if (tries.length > 1) details.push(`INFO: try ${tries.length} started, without reloading the page`); },
    attempts: (lines: string[]) => { tries[tries.length - 1] = lines; },
    text: () => [`Offrecord /tip test, ${new Date().toISOString().slice(0, 16)}Z`, `Device: ${device()}`, `Status: ${status}`, ...[...facts].flatMap(([k, v]) => [`${k}: ${v}`, ...(k === 'Private line' ? tries.flatMap((t, i) => t.map((a) => `  ${tries.length > 1 ? `Try ${i + 1}, a` : 'A'}${a.slice(1)}`)) : [])]), '', 'Details', ...details].join('\n'),
  };
}

export function PrivateLine() {
  const [ready, setReady] = useState(false), [state, setState] = useState(''), [attempts, setAttempts] = useState<string[]>([]), [box, setBox] = useState(''), [copied, setCopied] = useState('Copy results'), [done, setDone] = useState(false);
  const r = useRef<ReturnType<typeof report> | null>(null), out = useRef<HTMLTextAreaElement>(null), step = useRef(0), seen = useRef('');
  const show = () => setBox(r.current!.text());
  const testing = () => { const text = `Testing, step ${step.current} of ${STEPS}. Stay on this page.`; setState(text); r.current!.status(`NOT FINISHED, step ${step.current} of ${STEPS}`); show(); };
  const next = () => { step.current++; testing(); };

  async function storage(when: string, wiped: { removed: number; stuck: number }) {
    const { left, phantom } = await leftovers(), { say, note } = r.current!, ours = left.length ? left.join('; ') : phantom.length ? 'nothing from us' : 'nothing';
    say(wiped.stuck ? 'FAIL' : 'INFO', `${when}: deleted ${wiped.removed} Nym database(s)${wiped.stuck ? `, but ${wiped.stuck} would not go` : ''}`);
    say(left.length ? 'FAIL' : 'PASS', `${when}: left in browser storage: ${ours}`);
    for (const key of phantom) say('INFO', `${when}: ${key}, added by the Phantom extension, not by us`);
    note('Left in browser storage', ours + (phantom.length ? ` (plus ${phantom.length} added by the Phantom extension, not by us)` : '')); show();
  }

  useEffect(() => {
    if (r.current) return;
    r.current = report();
    const guard = (window as unknown as { leakGuard?: { scriptsBefore: number } }).leakGuard;
    r.current.say(guard?.scriptsBefore === 0 ? 'PASS' : 'FAIL', guard ? `leak guard loaded, with ${guard.scriptsBefore} scripts ahead of it` : 'the leak guard did not load');
    void wipe().then((w) => storage('When the page loaded', w)).then(() => { if (guard) setReady(true); else { setState('This page did not load fully. Reload it.'); setDone(true); } });
  }, []);

  /** Runs every test. Returns what to tell the visitor once the line is closed, and whether they can start again. */
  async function test(line: Line): Promise<{ words: string; again: boolean }> {
    const { note, problem, say } = r.current!, { ATTEMPTS, NoLine, PROOF, connect, secs, through, tidy } = line, tries = line.attempts;
    const from = performance.now();
    if (!(await connect())) {
      note('Private line', `did not open in ${tries.length} attempts, ${secs(from)} in all`); problem(`No private line after ${tries.length} attempts. Last one: ${tries.at(-1)!.text}`);
      say('FAIL', `the private line did not open in ${tries.length} attempts. No test was sent.`); return { words: tries.at(-1)!.text.includes(BLOCKED) ? `${FAILED} ${BLOCKED}` : FAILED, again: true };
    }
    say('PASS', `private line open and proven on attempt ${tries.length} of ${ATTEMPTS}, ${secs(from)} in all`);
    const ask = async (name: string, url: string, good: (status: number, body: string) => string | false, init: RequestInit = {}, retries = 0): Promise<string> => {
      const began = performance.now(); let bad = '';
      try { const a = await through(url, init, 60_000), ok = good(a.status, a.body); note('Private line', `open on attempt ${tries.length} of ${ATTEMPTS}`); if (ok !== false) { say('PASS', `${name}: ${ok}, ${secs(began)}`); show(); return `yes, ${secs(began)}`; } bad = `unexpected answer, HTTP ${a.status}`; }
      catch (e) { if (e instanceof NoLine) throw e; bad = tidy(e); }
      if (retries) { say('INFO', `${name}: ${bad}, ${secs(began)}. Trying once more.`); return ask(name, url, good, init, retries - 1); }
      problem(`${name} through Nym: ${bad}.`); say('FAIL', `${name}: ${bad}, ${secs(began)}`); show(); return `no, ${bad}`;
    };
    const chain = (name: string, url: string, id: number) => ask(name, url, (s, b) => { try { return s === 200 && Number(JSON.parse(b).result) === id && `answered as chain ${id}`; } catch { return false; } }, { method: 'POST', headers: { 'content-type': 'application/json' }, body: chainQuestion });
    next(); await ask('Outside address', 'https://api.ipify.org', (s, b) => { if (s !== 200 || !/^[\d.]+$/.test(b)) return false; seen.current = `${b.split('.').slice(0, 2).join('.')}.x.x`; return `ipify, an outside service, saw ${seen.current}, which is Nym's exit`; }, {}, 1);
    for (const [name, url] of MAINNET) { next(); note(`${name} through Nym`, await chain(name, url, 56)); }
    for (const [name, url] of TESTNET) { next(); await chain(name, url, 97); }
    next(); note('Our test endpoint through Nym', await ask('Our test endpoint', PROOF, (s, b) => s === 200 && b.includes('"offrecord-gate1"') && 'answered'));
    const { goAround } = await import('../../../net/direct-check'), policy = { refused: 0, answered: 0, unclear: 0 }; let guarded = 0;
    for (const [name, url, body] of [['Our test endpoint', PROOF, undefined], ...MAINNET.map(([n, u]) => [n, u, chainQuestion] as const)] as const) {
      next(); const d = await goAround(url, body); policy[d.policy]++; if (d.guard === 'refused') guarded++;
      if (d.guard !== 'refused') problem(`The leak guard did not stop a direct call to ${name}.`); say(d.guard === 'refused' ? 'PASS' : 'FAIL', `${name}, direct, leak guard: ${d.guard}`);
      if (d.policy === 'refused') say('PASS', `${name}, direct, browser policy: REFUSED. Nothing was sent.`);
      if (d.policy === 'answered') { problem(`${name} ANSWERED a direct call, outside Nym.`); say('FAIL', `${name}, direct, browser policy: ANSWERED. A real connection left this browser outside Nym.`); }
      if (d.policy === 'unclear') { problem(`A direct call to ${name} failed, but the browser did not say why.`); say('UNCLEAR', `${name}, direct, browser policy: no answer, and the browser named no rule: ${tidy(d.why)}`); }
    }
    note('Direct calls, leak guard', `${guarded} refused, ${3 - guarded} not refused`); note('Direct calls, browser policy', `${policy.refused} refused, ${policy.answered} answered, ${policy.unclear} unclear`);
    return { words: `Finished. The line is closed.${seen.current ? ` While it was open, ipify, an outside service that repeats back the address it sees, saw ${seen.current}, not yours.` : ''} To run it again, reload the page.`, again: false };
  }

  async function open() {
    const { begin, note, problem, say, status } = r.current!; let line: Line | undefined, end = { words: FAILED, again: true };
    setReady(false); setDone(false); setCopied('Copy results'); setAttempts([]); step.current = 0; seen.current = ''; begin(); status('NOT FINISHED, opening the line'); show();
    setState('First time only: about 5 MB. This usually takes 20 to 60 seconds. You can start writing.');
    try {
      const from = performance.now(); line = await import('../../../net/line'); const l = line;
      l.attempts.length = 0; // Three new attempts for every press.
      l.onChange(() => {
        const lines = l.attempts.map((a) => `Attempt ${a.n} of ${l.ATTEMPTS}: ${a.text}`); setAttempts(lines); r.current!.attempts(lines); note('Gateway port', l.ports());
        if (!l.attempts.at(-1)!.open) setState(`Opening a private line. Attempt ${l.attempts.length} of ${l.ATTEMPTS}. Keep this page open. You can keep writing.`); else if (step.current) testing();
        show();
      });
      try { await l.load(); say('PASS', `Nym code downloaded in ${l.secs(from)}`); end = await test(l); }
      catch (e) {
        if (!l.attempts.length) { note('Private line', 'did not open'); say('FAIL', 'Nym code did not download'); problem(`Nym's code did not download. (${l.tidy(e)})`); }
        else if (e instanceof l.NoLine) { note('Private line', `lost, and all ${l.ATTEMPTS} attempts are used`); say('FAIL', 'the private line was lost, and every attempt is used. The remaining tests were not sent.'); problem(l.tidy(e)); end = { words: 'The private line was lost during the test. Nothing you wrote was sent. Try again.', again: true }; }
        else { say('FAIL', `the test stopped: ${l.tidy(e)}`); problem(l.tidy(e)); }
      }
      if (step.current) { step.current = STEPS; testing(); }
      await storage('After closing the line', await l.close());
    } catch (e) { say('FAIL', 'part of the page did not download'); problem(`part of the page did not download, or did not close (${String((e as Error)?.message ?? e).slice(0, 120)})`); }
    // Only now is the result whole, so only now may it look finished or be copied.
    say('INFO', 'test finished'); status(end.again ? 'finished, the line failed' : 'finished'); show(); setState(end.words); setDone(true); if (end.again) setReady(true);
  }

  async function copy() { out.current?.select(); try { await navigator.clipboard.writeText(box); setCopied('Copied'); } catch { setCopied('Press copy on your keyboard'); } }

  return (
    <>
      <p><button type="button" onClick={open} disabled={!ready}>Open a private line</button></p>
      <p role="status">{state}</p>
      <ol>{attempts.map((a) => <li key={a.slice(0, 12)}>{a}</li>)}</ol>
      <p><label htmlFor="tip">What do you know?</label></p>
      <textarea id="tip" rows={5} autoComplete="off" />
      <h2>Test results</h2>
      <p><button type="button" onClick={copy} disabled={!done}>{copied}</button></p>
      <textarea id="results" className="results" aria-label="Test results" readOnly ref={out} value={box} />
    </>
  );
}

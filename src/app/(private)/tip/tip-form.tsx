'use client';
// Send a tip, start to finish. The code is shown and confirmed before anything is sent, so nobody ends up with a sent tip and no code.
import { useEffect, useRef, useState } from 'react';
import { useTyped } from '../../../ui/typed';
import type { ListedCase } from '../../../net/cases';
import { fromHex, toHex } from '../../../core/bytes';
import { keysFrom, newCode, readCode } from '../../../core/code';
import { MAX_LOCKED, MAX_MESSAGE, seal } from '../../../core/envelope';
import { makeStamp } from '../../../core/stamp';
import { NO_LOCK, State } from '../../../abi';
import { practiceSeal } from '../../../api';
import { COVER, networkOf, sourceAt, type Hex, type Line } from '../../../settings';
import { bytes, day, short, usdt } from '../../../words';
import { LinePanel, useLine, type Calls } from '../use-line';

type Step = 'write' | 'checking' | 'sealing' | 'code' | 'sending' | 'looking' | 'lost' | 'sent';
type Sealed = { caseId: number; tip: { caseId: number; claimKey: Hex; lockHash: Hex; envelope: Hex; stamp: number }; decideBy: number };
type Practice = { state: 'waiting' | 'approved' | 'slow'; read?: { message: string; locked: boolean } | null };
const pause = (ms: number) => new Promise((yes) => setTimeout(yes, ms));
const CLOSED = 'The private line is closed. Nothing was sent. Open it again.';

export function TipForm({ line: which, cases, down }: { line: Line; cases: ListedCase[]; down: boolean }) {
  const on = networkOf(which), practising = which === 'practice';
  const [picked, setPicked] = useState(cases.length === 1 ? cases[0].id : -1), [message, setMessage] = useState(''), [locked, setLocked] = useState('');
  const [step, setStep] = useState<Step>('write'), [words, setWords] = useState(''), [bad, setBad] = useState(''), [code, setCode] = useState(''), [last4, setLast4] = useState(''), [copied, setCopied] = useState('Copy');
  const [resting, setResting] = useState(false), [transaction, setTransaction] = useState(''), [practice, setPractice] = useState<Practice>({ state: 'waiting' }), [freshCase, setFreshCase] = useState(0);
  const busy = useRef(false), sealed = useRef<Sealed | null>(null), fresh = useRef<Promise<number> | null>(null), codeAt = useRef<HTMLHeadingElement>(null), doneAt = useRef<HTMLHeadingElement>(null);
  const line = useLine((calls) => { if (practising) void practiceCase(calls).catch(() => {}); });
  useTyped({ case: (v) => setPicked(Number(v)), message: setMessage, locked: setLocked });
  useEffect(() => { if (step === 'code') codeAt.current?.focus(); if (step === 'sent') doneAt.current?.focus(); }, [step]);

  /** A fresh practice case for this visit, asked for once. */
  function practiceCase(calls: Calls): Promise<number> {
    return (fresh.current ??= (async () => {
      const name = toHex(crypto.getRandomValues(new Uint8Array(20))), time = calls.now(); await pause(50);
      const r = await calls.api('practice', 'practice', on, { name, time, stamp: makeStamp(0, name, practiceSeal(time)) });
      if (r.status !== 200 || !r.json.caseId) throw new Error(r.json.error === 'resting' ? 'Practice is resting. Today’s 200 practice cases are used up. Try again tomorrow.' : 'The practice company did not open a case. Try again.');
      setFreshCase(r.json.caseId); return r.json.caseId as number;
    })().catch((e) => { fresh.current = null; throw e; }));
  }
  const tooLong = bytes(message) > MAX_MESSAGE || bytes(locked) > MAX_LOCKED, ready = line.state === 'open' && picked >= 0 && message.trim() !== '' && !tooLong;

  async function prepare() {
    const calls = line.calls.current; if (busy.current || !calls || !ready) return; busy.current = true; setBad(''); setStep('checking'); setWords('Checking the company’s key with two servers.');
    try {
      const caseId = practising ? await practiceCase(calls) : picked, seen = await calls.readCase(on, caseId);
      if (seen.how === 'split') throw new Error('Two BNB Chain servers gave different answers about this case, so one of them is wrong. Nothing was sent.');
      if (seen.how !== 'agree') throw new Error('Two servers have to agree on the company’s key, and they did not both answer. Nothing was sent. Try again.');
      const c = seen.value; if (c.state !== State.Open || c.tipsClose <= seen.at) throw new Error('This case no longer takes tips. Nothing was sent.');
      setStep('sealing'); setWords('Sealing. Stamping.'); await pause(50);
      const mine = code || newCode(), k = keysFrom(readCode(mine)), lockHash = locked.trim() ? k.lockHash : NO_LOCK; // The same code when this is a second try, because the visitor has already written it down.
      const envelope = seal({ message, locked: locked.trim() ? locked : '', lockKey: k.lockKey, inboxKey: fromHex(c.inboxKey), bound: { chainId: on.chain, contract: on.contract, caseId, claimKey: k.account.address, lockHash } });
      sealed.current = { caseId, decideBy: c.decideBy, tip: { caseId, claimKey: k.account.address, lockHash, envelope: toHex(envelope), stamp: makeStamp(caseId, k.account.address, envelope) } };
      if (code) { busy.current = false; return void send(); }
      setCode(mine); setStep('code'); setWords('');
    } catch (e) { setStep(code ? 'lost' : 'write'); setWords(''); setBad(e instanceof calls.NoLine ? CLOSED : (e as Error).message); }
    busy.current = false;
  }
  const typed = last4.toUpperCase().replace(/O/g, '0').replace(/[IL]/g, '1').trim(), confirmed = !!code && typed === code.slice(-4);

  async function send() {
    const calls = line.calls.current, s = sealed.current; if (busy.current || !calls || !s) return; busy.current = true; setBad(''); setResting(false); setStep('sending'); setWords('Sending.');
    try {
      let hash = '';
      try {
        const r = await calls.api('sendTip', 'tip', on, s.tip), { error, word } = r.json as { error?: string; word?: string };
        if (r.status === 200) hash = String(r.json.transaction ?? '');
        else if (error === 'resting') { setResting(true); throw new Error('Relay is resting. Today’s budget for fees is spent, so nothing was sent. Try again tomorrow, or post the sealed tip yourself.'); }
        else if (word === 'TipsClosed' || word === 'NotOpen') throw new Error('This case no longer takes tips. Nothing was sent.');
        else if (error === 'bad_tip' || error === 'bad_stamp') throw new Error('Our relay refused this tip. Nothing was sent. Try again.');
        // A used stamp, a used key or a server problem: it may have landed already, so look before saying anything.
      } catch (e) { if (!(e instanceof calls.Unsure)) throw e; }
      setStep('looking'); setWords('Checking on BNB Chain that it landed.');
      for (let i = 0; i < 10; i++) {
        if (i) await pause(3000); const seen = await calls.readCode(on, s.tip.claimKey);
        if ((seen.how === 'agree' || seen.how === 'one') && seen.value.tipId) {
          if (seen.value.caseId !== s.caseId || seen.value.lockHash.toLowerCase() !== s.tip.lockHash.toLowerCase()) throw new Error('A different tip was posted under your code. Don’t use this code. Reload the page and start again.');
          setTransaction(/^0x[0-9a-f]{64}$/i.test(hash) ? hash : ''); setMessage(''); setLocked(''); setStep('sent'); setWords(''); busy.current = false;
          if (practising) void watchPractice(calls, seen.value.tipId); else void line.finish(); return;
        }
      }
      setStep('lost'); setWords('');
    } catch (e) { setStep(code ? 'lost' : 'write'); setWords(''); setBad(e instanceof calls.NoLine ? CLOSED : (e as Error).message); }
    busy.current = false;
  }
  /** Practice only: wait for the practice company, then show exactly what it read. */
  async function watchPractice(calls: Calls, tipId: number) {
    const k = keysFrom(readCode(code)); setPractice({ state: 'waiting' });
    try {
      for (let i = 0; i < 25; i++) {
        const seen = await calls.readCode(on, k.account.address);
        if ((seen.how === 'agree' || seen.how === 'one') && seen.value.state === State.Approved && seen.value.approvedTip === tipId) {
          const r = await calls.api('practice', 'practice', on, await calls.signed(k.account, 'practice', on, tipId)).catch(() => undefined);
          setPractice({ state: 'approved', read: r?.status === 200 ? r.json.read : null }); await line.finish(); return;
        }
        await pause(2500);
      }
    } catch { /* The words below say what to do. */ }
    setPractice({ state: 'slow' }); void line.finish();
  }
  async function copy() { try { await navigator.clipboard.writeText(code); setCopied('Copied'); } catch { setCopied('Select the code and copy it'); } }

  const writing = step === 'write', after = code !== '';
  return (
    <>
      {!after && <>
        <section className="sheet paper" aria-labelledby="cases-title">
          <h2 id="cases-title">{practising ? 'The practice case' : 'Open cases'}</h2>
          <p className="hint">{practising ? 'Harbour Exchange is an invented company, played by our server. A fresh case is opened for you.' : 'Every visitor gets this same list.'}</p>
          {down && <p className="note bad">BNB Chain did not answer, so this list may be missing cases. Reload the page in a minute.</p>}
          {!cases.length && !down && <p className="note">There are no open cases right now. <a href="/tip?line=practice">Try the practice line.</a></p>}
          <fieldset disabled={!writing}><legend className="unseen">Pick a case</legend>
            {cases.map((c) => (
              <label className="case" key={c.id}>
                <input type="radio" name="case" value={c.id} checked={picked === c.id} onChange={() => setPicked(c.id)} />
                <span className="case-text"><strong>{c.title}</strong><span>{c.text}</span><span className="facts">{practising ? `${c.company}. Reward ${usdt(c.reward)} Practice USDT${freshCase ? `, locked. Case ${freshCase}.` : '.'}` : `Case ${c.id}. Reward ${usdt(c.reward)} ${on.tokenName}, locked. Tips close ${day(c.tipsClose)}. Decision by ${day(c.decideBy)}. Company ${short(c.company)}.`}</span></span>
              </label>
            ))}
          </fieldset>
        </section>
        <section className="sheet night-sheet" aria-labelledby="before-title"><h2 id="before-title">Before you write</h2><p>Leave out details only you would know. Don’t use a work device or work Wi-Fi. Loading this page shows your internet address to our host, Vercel. {COVER}</p></section>
        <LinePanel line={line} />
        <section className="sheet paper last-sheet" aria-labelledby="write-title">
          <h2 id="write-title">Your tip</h2><p className="hint">If the time could point to you, send it at another time of day.</p>
          <div className="field"><label htmlFor="message">What do you know?</label><textarea id="message" rows={7} autoComplete="off" disabled={step !== 'write'} value={message} onChange={(e) => setMessage(e.target.value)} aria-describedby="message-count" /><p className="count" id="message-count">{bytes(message).toLocaleString('en-GB')} of {MAX_MESSAGE.toLocaleString('en-GB')} bytes{bytes(message) > MAX_MESSAGE && '. Too long.'}</p></div>
          <div className="field"><label htmlFor="locked">Keep this part locked until I claim (optional).</label><p className="hint" id="locked-hint">Put the proof here. The company sees that it exists, and can open it once you claim. By then it has already approved you, and it can’t take the reward back for 90 days.</p><textarea id="locked" rows={4} autoComplete="off" disabled={step !== 'write'} value={locked} onChange={(e) => setLocked(e.target.value)} aria-describedby="locked-hint locked-count" /><p className="count" id="locked-count">{bytes(locked)} of {MAX_LOCKED} bytes{bytes(locked) > MAX_LOCKED && '. Too long.'}</p></div>
          {bad && <p className="note bad" role="alert">{bad}</p>}
          <p><button type="button" onClick={prepare} disabled={!ready || step !== 'write'}>Seal my tip</button></p>
          <p className="hint" role="status">{words || (ready ? 'Next you get your callback code. Nothing is sent before you have written it down.' : line.state !== 'open' ? 'Open a private line first. You can write while it opens.' : picked < 0 ? 'Pick a case first.' : 'Write your tip first.')}</p>
        </section>
      </>}

      {after && (
        <section className="sheet paper print" aria-labelledby="code-title">
          <h2 id="code-title" className="keep" tabIndex={-1} ref={codeAt}>Write this down. It is the only way to get paid.</h2>
          <p className="code keep" data-code>{code}</p>
          <p className="keep">We can’t recover it. It isn’t saved on this device.</p>
          <p className="row"><button type="button" className="quiet" onClick={copy}>{copied}</button><button type="button" className="quiet" onClick={() => window.print()}>Print</button></p>
          {step !== 'sent' && <div className="field"><label htmlFor="last4">Type the last 4 characters</label><input type="text" id="last4" className="last4" autoComplete="off" autoCapitalize="characters" spellCheck={false} maxLength={4} value={last4} disabled={step !== 'code'} onChange={(e) => setLast4(e.target.value)} /></div>}
          {step === 'code' && <><p><button type="button" onClick={send} disabled={!confirmed}>Send my sealed tip</button></p><p className="hint" role="status">{confirmed ? 'That matches.' : typed.length === 4 ? 'That does not match. Check the code you wrote down.' : 'This proves you have written it down.'}</p></>}
          {(step === 'sending' || step === 'looking' || step === 'checking' || step === 'sealing') && <p role="status"><strong>{words}</strong></p>}
        </section>
      )}
      {after && step !== 'sent' && line.state !== 'open' && <LinePanel line={line} />}
      {step === 'lost' && (
        <section className="sheet paper last-sheet" aria-labelledby="lost-title">
          <h2 id="lost-title">Your tip has not landed</h2>
          <p role="alert">{bad || 'We can’t see it on BNB Chain. It may still be on its way.'} Your code stays the same.</p>
          <p className="row"><button type="button" onClick={prepare} disabled={line.state !== 'open'}>Send it again</button></p>
          <p className="hint">Sending again is safe. The contract takes one tip for each code.</p>
          {resting && sealed.current && <details><summary>Post the sealed tip yourself</summary><p>Anyone can post it. Open the <a href={`${on.explorer}/address/${on.contract}#writeContract`} rel="noreferrer">contract on BscScan</a> from another wallet and connection, choose <strong>postTip</strong>, and paste these four values. Whoever posts it can’t read it, but BscScan and that wallet will see who posted it. <a href={sourceAt('README.md#post-a-tip-without-our-server')} rel="noreferrer">How it works</a></p><textarea className="copy-me" rows={6} readOnly aria-label="The four values" value={[sealed.current.tip.caseId, sealed.current.tip.claimKey, sealed.current.tip.lockHash, sealed.current.tip.envelope].join('\n\n')} /></details>}
        </section>
      )}
      {step === 'sent' && (
        <section className="sheet paper last-sheet" aria-labelledby="sent-title">
          <h2 id="sent-title" tabIndex={-1} ref={doneAt}>Your sealed tip is on BNB Chain.</h2>
          {transaction ? <p><a href={`${on.explorer}/tx/${transaction}`} target="_blank" rel="noreferrer">See it on BscScan</a>. <span className="hint">The link opens outside the private line, so BscScan sees your internet address.</span></p> : <p className="hint">BNB Chain shows it under your code.</p>}
          {!practising && <p>Come back with your code after the decision date{sealed.current ? `, ${day(sealed.current.decideBy)}` : ''}.</p>}
          {!practising && <p className="hint">{line.words}</p>}
          {practising && practice.state === 'waiting' && <p role="status"><strong>Harbour Exchange is reading it.</strong> This usually takes about 15 seconds.</p>}
          {practising && practice.state === 'slow' && <p role="status" className="note">The practice company has not approved it yet. Your tip is safe. Check with your code on the claim page.</p>}
          {practising && practice.state === 'approved' && <div className="seen" role="status"><h3>Harbour Exchange approved your tip.</h3>{practice.read ? <><p className="hint">This is what the practice company read:</p><blockquote>{practice.read.message}</blockquote><p className="hint">{practice.read.locked ? 'Locked part: yes. It is still shut, and the company can’t open it.' : 'Locked part: no.'}</p></> : <p className="hint">Its answer about what it read did not arrive. The approval is on BNB Chain.</p>}</div>}
          {practising && practice.state !== 'waiting' && <><p>Now be Zac a week later, on another device. The claim page knows nothing about you, so have your code ready.</p><p><a className="button" href="/claim?line=practice">Claim with your code</a></p></>}
        </section>
      )}
    </>
  );
}

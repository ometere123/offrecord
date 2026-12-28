'use client';
// Claim with the code alone, from any device. The page checks everything itself before it signs, and it never says more than it has seen.
import { useEffect, useRef, useState } from 'react';
import { useTyped } from '../../../ui/typed';
import { toHex } from '../../../core/bytes';
import { claimTypedData } from '../../../core/claim';
import { keysFrom, readCode } from '../../../core/code';
import { checkQuote, refundOf } from '../../../core/quote';
import { checkZcashAddress } from '../../../core/zaddr';
import { State } from '../../../abi';
import type { CodeStatus } from '../../../net/calls';
import { mayPay, networkOf, NOBODYS, PRACTICE_ZEC, type Hex, type Line } from '../../../settings';
import { clock, day, refundWords, usdt, wordFor, type Evidence } from '../../../words';
import { LinePanel, useLine, type Calls } from '../use-line';

type Keys = ReturnType<typeof keysFrom>;
type Offer = { payTo: Hex; amount: bigint; zec: string; cost: string; route: 'simulated' | 'private' | 'unclear' | 'public'; ordinary: string; address: string; at: number };
type Payout = Evidence & { came: bigint; more: boolean; transaction: string; payTo: string; zec: string; at: number; trouble: string };
type Read = { message: string; locked: boolean; opened?: string };
const pause = (ms: number) => new Promise((yes) => setTimeout(yes, ms));
const VALID = 20 * 60; // The claim runs out 20 minutes after signing.
const NOT_BACK = 'Both BNB Chain servers have to show your refund first, and they don’t yet. Nothing was sent. Try again in a minute.';
const LINE_GONE = 'The private line is closed. Nothing was sent. Open it again.';

export function ClaimForm({ line: which }: { line: Line }) {
  const on = networkOf(which), practising = which === 'practice';
  const [code, setCode] = useState(''), [codeBad, setCodeBad] = useState(''), [bad, setBad] = useState(''), [working, setWorking] = useState(''), [checked, setChecked] = useState(0);
  const [status, setStatus] = useState<CodeStatus | null>(null), [unclear, setUnclear] = useState(''), [zec, setZec] = useState(''), [offer, setOffer] = useState<Offer | null>(null), [agreed, setAgreed] = useState(false), [accepted, setAccepted] = useState(false);
  const [payout, setPayout] = useState<Payout | null>(null), [retrying, setRetrying] = useState(false), [arrived, setArrived] = useState(false), [read, setRead] = useState<Read | null>(null), [noir, setNoir] = useState('');
  const keys = useRef<Keys | null>(null), busy = useRef(false), watching = useRef(0), statusAt = useRef<HTMLHeadingElement>(null);
  const line = useLine(() => {});
  useTyped({ code: setCode });
  useEffect(() => () => { watching.current++; }, []);
  useEffect(() => { if (status || unclear) statusAt.current?.focus(); }, [status?.tipId, unclear, arrived]);

  /** One thing at a time. A second press while something runs does nothing. */
  async function once(words: string, work: (calls: Calls) => Promise<void>) {
    const calls = line.calls.current; if (busy.current || !calls) return; busy.current = true; setBad(''); setWorking(words);
    try { await work(calls); } catch (e) { setBad(e instanceof calls.NoLine ? LINE_GONE : e instanceof calls.Unsure ? 'No answer came back. Nothing was lost. Try again.' : String((e as Error).message)); }
    setWorking(''); busy.current = false;
  }
  /** Asks both servers. A server that has not caught up yet gets two more chances before the page says "Unclear". */
  async function lookUp(calls: Calls): Promise<CodeStatus | undefined> {
    let why = ''; for (let i = 0; i < 3; i++) { if (i) await pause(3000); const seen = await calls.readCode(on, keys.current!.account.address); if (seen.how === 'agree' || (seen.how === 'one' && i === 2)) { setUnclear(''); setStatus(seen.value); setChecked(Date.now()); return seen.value; } why = 'why' in seen ? seen.why : 'only one server answered'; }
    setUnclear(why); return undefined;
  }
  /** What NEAR sent back to the code's address. Nothing counts until both servers show the same, and it is really the refund and not a little that a stranger sent. */
  const cameBack = async (calls: Calls, reward: bigint) => { const seen = await calls.readCode(on, keys.current!.account.address); return seen.how === 'agree' ? refundOf(seen.value.back, reward) : 0n; };
  const check = () => {
    let secret: Uint8Array; try { secret = readCode(code); setCodeBad(''); } catch (e) { setCodeBad((e as Error).message); return; }
    keys.current = keysFrom(secret); setOffer(null); setPayout(null); setRetrying(false); setArrived(false);
    void once('Looking on BNB Chain.', async (calls) => { const s = await lookUp(calls); if (s?.tipId && s.state === State.Paid && s.approvedTip === s.tipId) void follow(calls, s); });
  };

  // ---------- the quote, and the four checks ----------
  const typed = checkZcashAddress(zec), address = typed.ok && !mayPay(on, typed.address) ? { ok: false as const, why: NOBODYS } : typed;
  const getQuote = () => once('Asking for a quote, and checking it.', async (calls) => {
    const s = status!, k = keys.current!; if (!address.ok) return; setOffer(null); setAccepted(false);
    // The first quote is always for the whole reward. After a refund it has to be for exactly what we ourselves see on BNB Chain.
    const amount = retrying ? await cameBack(calls, s.reward) : s.reward; if (!amount) throw new Error(NOT_BACK);
    const r = await calls.api('quote', 'quote', on, await calls.signed(k.account, 'quote', on, s.tipId, address.address));
    if (r.status === 429) throw new Error('Five quotes an hour is the limit for one tip. Wait a while, then try again.');
    if (r.json.error === 'not_refunded') throw new Error(NOT_BACK);
    if (r.status !== 200) throw new Error(r.json.error === 'bad_address' ? 'Our server refused this address.' : 'No quote right now. Nothing was sent. Try again in a minute.');
    if (!on.near) { if (r.json.simulated !== true || !/^0x[0-9a-fA-F]{40}$/.test(r.json.payTo)) throw new Error('This practice quote looks wrong, so we stopped.'); setOffer({ payTo: r.json.payTo, amount, zec: '', cost: '', route: 'simulated', ordinary: '', address: address.address, at: Date.now() }); return; }
    // Checks 1 to 3: NEAR signed it, for this amount, this address and this refund, and it is fresh.
    let ok: ReturnType<typeof checkQuote>; try { ok = checkQuote(r.json.quote, { reward: amount, recipient: address.address, refundTo: k.account.address, now: calls.now() }); } catch (e) { throw new Error(`We stopped. ${(e as Error).message} Nothing was signed or sent.`); }
    const q = r.json.quote.quote, made = { payTo: ok.payTo, amount, zec: ok.zec, cost: (Number(q.amountInUsd) - Number(q.amountOutUsd)).toFixed(2), ordinary: String(r.json.ordinary ?? ''), address: address.address, at: Date.now() };
    if (r.json.route !== 'private') { setOffer({ ...made, route: 'public' }); return; }
    await checkRoute(calls, made);
  });
  /** Check 4: it really is private. NEAR's signature does not cover that, so the page asks NEAR's public page itself. */
  async function checkRoute(calls: Calls, made: Omit<Offer, 'route'>) {
    const route = await calls.privateRoute(made.payTo, made.ordinary);
    if (route === 'public') { setOffer(null); throw new Error('We stopped. NEAR’s public page can find this payout, so it would not be private. Nothing was signed or sent.'); }
    setOffer({ ...made, route });
  }
  const again = () => once('Asking NEAR’s public page again.', (calls) => checkRoute(calls, offer!));

  // ---------- the claim ----------
  const getPaid = () => once(retrying ? 'Sending your USDT to the new quote.' : 'Signing, and sending the claim.', async (calls) => {
    const s = status!, o = offer!, k = keys.current!; if (!agreed) return;
    if (!mayPay(on, o.address) || (on.near && o.payTo.toLowerCase() === o.ordinary.toLowerCase())) { setOffer(null); throw new Error(`We stopped. ${NOBODYS} Nothing was signed or sent.`); }
    if (Date.now() - o.at > 25 * 60_000) { setOffer(null); throw new Error('That quote is too old. Get a new one.'); }
    if (retrying) return retry(calls, s, o, k);
    const validUntil = calls.now() + VALID, lockKey = toHex(k.lockKey), signature = await k.account.signTypedData(claimTypedData(on.chain, on.contract, { tipId: s.tipId, payTo: o.payTo, validUntil, lockKey }));
    try {
      const r = await calls.api('sendClaim', 'claim', on, { tipId: s.tipId, payTo: o.payTo, validUntil, lockKey, signature }), { error, word } = r.json as { error?: string; word?: string };
      // Only a clear refusal, made before anything was sent, means "nothing was paid". Anything else is not an answer, and the page goes and looks.
      if (r.status !== 200 && (word || ['resting', 'not_our_quote', 'bad_claim'].includes(error ?? ''))) { const seen = await lookUp(calls); if (seen?.state === State.Approved) { setOffer(null); throw new Error(word === 'QuoteExpired' ? 'The relay was too slow and your signature ran out. Nothing was paid. Get a new quote.' : error === 'resting' ? 'Relay is resting. Nothing was sent. Try again later.' : `The claim was refused before it was sent${word ? ` (${word})` : ''}. Nothing was paid. Get a new quote and try again.`); } }
    } catch (e) { if (!(e instanceof calls.Unsure)) throw e; }
    // Whether or not an answer came back, the page looks it up. It never sends a second claim because the first is slow.
    setPayout({ released: undefined, near: '', zcash: '', back: false, came: 0n, more: false, transaction: '', payTo: o.payTo, zec: '', at: Date.now(), trouble: '' }); void follow(calls, s, o.payTo, validUntil);
  });
  async function retry(calls: Calls, s: CodeStatus, o: Offer, k: Keys) {
    const me = k.account.address, left = async () => { const seen = await calls.readCode(on, me); return seen.how === 'agree' ? seen.value.back : undefined; };
    const enough = async () => { const back = await left(); if (back === undefined) throw new Error(NOT_BACK); if (back < o.amount) { setOffer(null); throw new Error('Less USDT is at your code’s address than this quote is for, so we stopped. Nothing was sent. Get a new quote.'); } };
    await enough();
    if (await calls.needsGas(on, me)) {
      const g = await calls.api('gas', 'gas', on, await calls.signed(k.account, 'gas', on, s.tipId)); if (g.status !== 200 && g.json.error !== 'already_used') throw new Error('Our server did not send the gas money. Your USDT is still safe with your code. Try again.');
      for (let i = 0; i < 10 && (await calls.needsGas(on, me)); i++) await pause(2000); await enough();
    }
    await calls.sendRefund(on, k.account, o.payTo, o.amount); // Exactly what the quote is for. Anything a stranger added stays behind.
    try { // For a moment both servers can still show the old balance. Until it has left, "Refunded" would be the old news.
      let gone = false; for (let i = 0; i < 20 && !gone; i++) { if (i) await pause(2000); const back = await left(); gone = back !== undefined && back < o.amount; }
      if (!gone) throw new Error('BNB Chain has not shown your USDT leaving yet. It may still be on its way. Wait a minute, then check your code again. It can’t be sent twice.');
    } catch (e) { if (e instanceof calls.NoLine) throw new Error('The private line closed after your USDT was sent. Open it again and check your code to see how it went.'); throw e; }
    setRetrying(false); setPayout({ ...payout!, near: 'PENDING_DEPOSIT', back: false, came: 0n, at: Date.now(), trouble: '' }); void follow(calls, s);
  }

  // ---------- following it ----------
  /** Asks every 10 seconds for 10 minutes, then every minute. Each word on the screen has its own evidence. */
  async function follow(calls: Calls, s: CodeStatus, mine?: Hex, until = 0) {
    const me = ++watching.current, k = keys.current!, from = Date.now(); let last = null as Payout | null;
    while (watching.current === me) {
      try {
        const r = await calls.api('payout', 'payout', on, await calls.signed(k.account, 'payout', on, s.tipId)); if (r.status !== 200) throw new Error('our server did not answer');
        const seen: { payTo: Hex } | false | undefined = last?.released ? { payTo: last.payTo as Hex } : await calls.released(on, String(r.json.transaction ?? ''), { caseId: s.caseId, tipId: s.tipId, reward: s.reward, payTo: mine });
        let near = String(r.json.status), came = 0n;
        if (near === 'REFUNDED') { came = await cameBack(calls, s.reward); if (!came && r.json.retryStatus) near = String(r.json.retryStatus); }
        last = { released: seen === undefined ? undefined : !!seen, near, zcash: String(r.json.zcash ?? ''), zec: String(r.json.zec ?? ''), back: came > 0n, came, more: r.json.retryStatus === 'REFUNDED', transaction: String(r.json.transaction ?? ''), payTo: (seen && seen.payTo) || mine || '', at: Date.now(), trouble: '' };
      } catch (e) { if (watching.current !== me) return; if (!last) setPayout((p) => p && { ...p, at: Date.now() }); if (e instanceof calls.NoLine) { if (watching.current === me) { setPayout((p) => p && { ...p, trouble: 'the private line closed' }); } return; } last = last ? { ...last, trouble: 'the last check got no answer' } : null; }
      if (watching.current !== me) return; if (last) setPayout(last);
      if (!last?.released && until && calls.now() > until + 60) { // The signature has run out, so the contract would refuse it now. If both servers still show the reward locked, that is proof that it was not paid.
        const c = await calls.readCode(on, k.account.address).catch(() => undefined); if (watching.current !== me) return;
        if (c?.how === 'agree' && c.value.state === State.Approved && c.at > until) { setPayout(null); setOffer(null); setBad('Your claim ran out before BNB Chain took it. Both servers show the reward still locked for you. Get a new quote and try again.'); return; }
      }
      const word = last ? wordFor(last) : 'Still checking'; if (word === 'Simulated' && practising && !read) await whatTheySee(calls, s); if (word === 'Swapped' || word === 'Refunded' || word === 'Simulated') return;
      await pause(last?.released ? (Date.now() - from < 600_000 ? 10_000 : 60_000) : 3000);
    }
  }
  /** Practice only: what the company can read now that the claim is public. */
  async function whatTheySee(calls: Calls, s: CodeStatus) { const r = await calls.api('practice', 'practice', on, await calls.signed(keys.current!.account, 'practice', on, s.tipId)).catch(() => undefined); if (r?.status === 200 && r.json.read) setRead(r.json.read); }
  async function finish() { watching.current++; keys.current = null; setCode(''); setZec(''); setOffer(null); setArrived(true); await line.finish(); }
  async function askNoir() {
    const wallet = (window as unknown as { noirwallet?: { zcash?: { request(q: { method: string }): Promise<{ shielded?: string }> } } }).noirwallet?.zcash;
    if (!wallet) { setNoir('NoirWallet was not found in this browser. You can paste an address instead.'); return; }
    try { const got = String((await wallet.request({ method: 'zcash_requestAccounts' }))?.shielded ?? ''), ok = checkZcashAddress(got); if (!ok.ok) { setNoir(`NoirWallet gave an address we can’t use. ${ok.why}`); return; } setZec(got); setNoir('Filled in from NoirWallet.'); setOffer(null); } catch { setNoir('NoirWallet did not share an address. You can paste one instead.'); }
  }

  const s = status, mine = !!s?.tipId && s.approvedTip === s.tipId, late = s ? Date.now() / 1000 > s.decideBy : false, open = line.state === 'open', word = payout ? wordFor(payout) : null, asking = (mine && s?.state === State.Approved && !payout) || retrying;
  if (arrived) return <section className="sheet paper last-sheet"><h2 tabIndex={-1} ref={statusAt}>Done. You can close this page. Nothing was saved here.</h2><p className="hint">{line.words}</p>{practising && <><p>That was the whole story, with practice money. A real claim differs in one step: NEAR swaps the USDT and private ZEC arrives.</p><p className="row"><a className="button" href="/trace">Now try to find Zac</a></p></>}</section>;
  return (
    <>
      <LinePanel line={line} />
      <section className="sheet paper">
        <div className="field"><h2><label htmlFor="code">Enter your callback code</label></h2><textarea id="code" className="code-in" rows={2} autoComplete="off" autoCapitalize="characters" spellCheck={false} placeholder="0000-0000-0000-0000-0000-0000-0000" value={code} disabled={!!working || !!payout} onChange={(e) => { setCode(e.target.value); setCodeBad(''); setStatus(null); setUnclear(''); setOffer(null); }} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (open) check(); } }} aria-describedby="code-hint" /><p className="hint" id="code-hint">Seven groups of four. Capitals and dashes don’t matter. It stays on this device.</p></div>
        {codeBad && <p className="note bad" role="alert">{codeBad}</p>}
        <p><button type="button" onClick={check} disabled={!open || !code.trim() || !!working || !!payout}>Check my code</button></p>
        <p role="status" className="hint">{working && !asking ? working : !open && line.state !== 'finished' ? 'Open a private line first. You can type your code while it opens.' : ''}</p>
        {bad && !asking && <p className="note bad" role="alert">{bad}</p>}
      </section>

      {unclear && !payout && <section className="sheet paper last-sheet"><h2 tabIndex={-1} ref={statusAt}>Unclear</h2><p>BNB Chain’s two servers did not give one clear answer: {unclear}.</p><p>{checked ? `The last clear answer was at ${clock(checked)}.` : 'We have no earlier answer.'} Nothing was sent. Check again in a minute.</p></section>}

      {s && !unclear && !payout && (
        <section className="sheet paper last-sheet" aria-labelledby="status-title">
          {!s.tipId ? <><h2 id="status-title" tabIndex={-1} ref={statusAt}>Not found</h2><p>No tip was sent with this code. Check each character.</p></>
            : s.state === State.Open && !late ? <><h2 id="status-title" tabIndex={-1} ref={statusAt}>Received.</h2><p>The company has until {day(s.decideBy)} to decide.</p></>
            : s.state === State.Open ? <><h2 id="status-title" tabIndex={-1} ref={statusAt}>The company did not decide in time.</h2><p>Its time ran out on {day(s.decideBy)}. The reward goes back to it, and your locked part was never opened.</p></>
            : s.state === State.Returned ? <><h2 id="status-title" tabIndex={-1} ref={statusAt}>{mine ? 'Nobody claimed this reward in 90 days.' : 'The company did not decide in time.'}</h2><p>{mine ? 'It went back to the company.' : 'Its reward went back.'}</p></>
            : !mine ? <><h2 id="status-title" tabIndex={-1} ref={statusAt}>The company chose another tip.</h2><p>Your locked part was never opened.</p></>
            : s.state === State.Approved ? <><h2 id="status-title" tabIndex={-1} ref={statusAt} className="big">You’re approved: {usdt(s.reward)} {on.tokenName}.</h2><p>Claim before {day(s.claimBy)}. If the time could point to you, wait a while first.</p></>
            : <><h2 id="status-title" tabIndex={-1} ref={statusAt}>Released.</h2><p>The contract has paid this reward. Looking up what happened next.</p></>}
        </section>
      )}

      {asking && s && (
        <section className="sheet paper last-sheet" aria-labelledby="pay-title">
          <h2 id="pay-title">{retrying ? 'Try again with a new address' : 'Where should it go?'}</h2>
          {retrying && payout && <p>The new quote is for the {usdt(payout.came)} USDT that came back.</p>}
          <div className="field"><label htmlFor="zec">A brand new private Zcash address (starts with u1).</label><p className="hint" id="zec-hint">Never reuse one. ZODL and NoirWallet can show one. {on.near ? 'Our server and NEAR will see this address. They don’t know whose it is.' : 'In practice nothing is sent to it.'}</p><textarea id="zec" className="address" rows={5} autoComplete="off" autoCapitalize="none" spellCheck={false} value={zec} disabled={!!working} onChange={(e) => { setZec(e.target.value); setOffer(null); setNoir(''); }} aria-describedby="zec-hint zec-says" /><p className={zec && !address.ok ? 'note bad' : 'hint'} id="zec-says" role="status">{noir || (zec ? (address.ok ? 'This is a private address.' : address.why) : '')}</p></div>
          <p className="row"><button type="button" className="quiet" onClick={askNoir} disabled={!!working}>Fill in from NoirWallet</button>{!on.near && <button type="button" className="quiet" onClick={() => { setZec(PRACTICE_ZEC); setOffer(null); setNoir('A practice address that nobody owns.'); }} disabled={!!working}>I don’t have one. Use a practice address</button>}</p>
          {!offer && <p><button type="button" onClick={getQuote} disabled={!address.ok || !open || !!working}>Get a quote</button></p>}
          {offer && offer.route === 'simulated' && <div className="note"><p><span className="tag">Simulated</span></p><p>NEAR has no test network, so this quote is a stand-in. The contract will really pay {usdt(s.reward)} Practice USDT, to a one-time address that plays NEAR’s part.</p></div>}
          {offer && offer.route !== 'simulated' && <><p className="big">You receive about {offer.zec} ZEC.</p><p>Fees and price movement: about ${offer.cost}.</p>
            <ul className="ticks"><li><i className="tick" aria-hidden="true" />NEAR signed this quote.</li><li><i className="tick" aria-hidden="true" />It pays your address.</li><li><i className="tick" aria-hidden="true" />Refunds come only to your code.</li>{offer.route === 'private' && <li><i className="tick" aria-hidden="true" />NEAR’s public page can’t find it.</li>}</ul></>}
          {offer?.route === 'unclear' && !accepted && <div className="note bad"><p>We couldn’t confirm the private route. You can wait, or continue and trust our server, which asked for it.</p><p className="row"><button type="button" onClick={again} disabled={!!working}>Wait and try again</button><button type="button" className="quiet" onClick={() => setAccepted(true)} disabled={!!working}>Continue</button></p></div>}
          {offer?.route === 'public' && <div className="note bad"><p>Public route. Your new address will be visible, but not what you do with it.</p>{!accepted && <p><button type="button" className="quiet" onClick={() => setAccepted(true)}>Continue on the public route</button></p>}</div>}
          {offer && (offer.route === 'simulated' || offer.route === 'private' || accepted) && <><label className="check"><input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} /><span>I’m not in a restricted country or on a sanctions list. I understand payments can’t be reversed.</span></label><p><button type="button" onClick={getPaid} disabled={!agreed || !open || !!working}>Get paid</button></p></>}
          <p role="status" className="hint">{working}</p>{bad && <p className="note bad" role="alert">{bad}</p>}
        </section>
      )}

      {payout && word && !retrying && (
        <section className="sheet paper last-sheet" aria-labelledby="progress-title" data-word={word}>
          <h2 id="progress-title">{!payout.released ? 'Still checking' : word === 'Refunded' ? 'The swap didn’t go through.' : 'Your payout'}</h2>
          <ol className="progress" role="status">
            <li><i className={payout.released ? 'dot yes' : 'dot'} aria-hidden="true" /><strong>{payout.released ? 'Released by the contract' : 'Still checking'}</strong><span className="hint">{payout.released ? <><a href={`${on.explorer}/tx/${payout.transaction}`} target="_blank" rel="noreferrer">See the transaction</a>. The link opens outside the private line.</> : <>We are asking two BNB Chain servers for your payout, and we have no answer that proves it yet. This says nothing about whether it was paid. Last check: {clock(payout.at)}. Nothing is sent twice.</>}</span></li>
            {payout.released && word === 'Simulated' && <li><i className="dot" aria-hidden="true" /><strong>Swap to private ZEC <span className="tag">Simulated</span></strong><span className="hint">NEAR has no test network. With a real reward, NEAR would now swap the USDT and send private ZEC to your address. Once our first real payout is done, its real times will be shown here.</span></li>}
            {payout.released && word !== 'Simulated' && word !== 'Refunded' && <li><i className={word === 'Swapped' ? 'dot yes' : 'dot'} aria-hidden="true" /><strong>{word}</strong><span className="hint">{word === 'Swapped' ? `NEAR says it sent ${payout.zec} ZEC.` : word === 'Swapping' ? 'NEAR is working on it. This usually takes a few minutes.' : word === 'Unclear' ? `NEAR’s word for it is ${payout.near}. We can’t tell where the money is yet. A refund would come back to your code.` : payout.near === 'REFUNDED' ? 'NEAR says it sent your USDT back. We are waiting until both BNB Chain servers show it at your code’s address.' : 'We have no answer from NEAR yet.'} Last check: {clock(payout.at)}{payout.trouble ? `, and ${payout.trouble}` : ''}.</span></li>}
            {word === 'Swapped' && <li><i className="dot" aria-hidden="true" /><strong>Has it arrived?</strong><span className="hint">Only your wallet can tell. We can’t see it.</span></li>}
          </ol>
          {word === 'Refunded' && <><p>Your USDT is safe with your code. {refundWords(status!.reward, payout.came, payout.more)}</p><p><button type="button" onClick={() => { watching.current++; setRetrying(true); setOffer(null); setZec(''); setAgreed(false); }}>Try again</button></p></>}
          {word === 'Simulated' && read?.locked && <div className="seen"><h3>What Harbour Exchange sees now</h3>{read.opened ? <><p className="hint">Your locked part. Opened when the tipster claimed:</p><blockquote>{read.opened}</blockquote></> : <p className="hint">Your locked part is about to open. The key for it was inside your claim.</p>}</div>}
          {word === 'Swapped' && <p><button type="button" onClick={finish}>I can see it in my wallet</button></p>}
          {word === 'Simulated' && <p><button type="button" onClick={finish}>Finish</button></p>}
          {payout.trouble === 'the private line closed' && <p className="note">The private line closed. The payout goes on without it. Open the line and check your code again to see how it went.</p>}
          {bad && <p className="note bad" role="alert">{bad}</p>}
        </section>
      )}
    </>
  );
}

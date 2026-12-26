'use client';
// The company's desk: open a case, read sealed tips, approve one, and see the locked part once it is claimed. Sealed tips are opened in this browser only.
import { x25519 } from '@noble/curves/ed25519.js';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useTyped } from '../../../ui/typed';
import { encodeFunctionData, isAddress, parseEther, stringToHex, type Hex } from 'viem';
import { OFFRECORD, State, TOKEN } from '../../../abi';
import { fromHex, toHex } from '../../../core/bytes';
import { inboxMessage, inboxSecretFrom, open, unlock } from '../../../core/envelope';
import { allowanceOf, attempt, casesOf, gasMoneyOf, landed, tipsOf, tokensOf, type SealedTip, type Whole } from '../../../net/direct';
import { CHAIN, MAX_REWARD, MIN_REWARD, NETWORKS } from '../../../settings';
import { bytes, day, short, usdt } from '../../../words';
import { accountOf, said, send, sign, switchTo, useWallets, type Wallet } from './wallet';

const on = NETWORKS[CHAIN], DAY = 86_400, MAX_TITLE = 80, MAX_TEXT = 1800;
type Me = { wallet: Wallet; address: Hex; tokens: bigint; gas: bigint };
type Read = SealedTip & { said?: { message: string; locked: boolean; opened?: string } };
const NO: Record<string, string> = { BadDates: 'Check the dates. Tips must close in the future, and you must decide after that, within a year.', BadReward: `The reward must be from ${MIN_REWARD} to ${MAX_REWARD} ${on.tokenName}.`, TransferFromFailed: `Your wallet does not hold enough ${on.tokenName}.`, NotCompany: 'This wallet did not open that case.', NotOpen: 'That case is already settled.', TooLate: 'The time to decide has run out.', TooEarly: 'It is too early to take the reward back.' };
const isoDay = (days: number) => { const d = new Date(Date.now() + days * DAY * 1000); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
/** The end of that day, on this computer's clock. */
const endOf = (date: string) => Math.floor(new Date(`${date}T23:59:59`).getTime() / 1000);
const when = (seconds: number) => new Date(seconds * 1000).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const stateWord = (c: Whole) => ({ [State.Open]: Date.now() / 1000 > c.facts.decideBy ? 'Time ran out' : 'Open', [State.Approved]: 'Approved, waiting for the claim', [State.Paid]: 'Released', [State.Returned]: 'Taken back' })[c.facts.state as 1] ?? 'Unknown';
const canReturn = (c: Whole) => { const now = Date.now() / 1000; return (c.facts.state === State.Open && now > c.facts.decideBy) || (c.facts.state === State.Approved && now > c.facts.claimBy); };

export function Desk({ onSample }: { onSample: () => void }) {
  const wallets = useWallets(), [me, setMe] = useState<Me | null>(null), [bad, setBad] = useState(''), [doing, setDoing] = useState(''), [done, setDone] = useState<{ words: string; hash?: Hex } | null>(null);
  const [hasKey, setHasKey] = useState(false), [cases, setCases] = useState<Whole[] | null>(null), [record, setRecord] = useState<{ who: Hex; cases: Whole[] } | null>(null), [look, setLook] = useState('');
  const secret = useRef<Uint8Array | null>(null), busy = useRef(false);

  async function once(words: string, work: () => Promise<void>) { if (busy.current) return; busy.current = true; setBad(''); setDone(null); setDoing(words); try { await work(); } catch (e) { const m = said(e); setBad(NO[m] ?? m); } setDoing(''); busy.current = false; }
  const money = async (address: Hex) => { const [tokens, gas] = await Promise.all([tokensOf(on, address), gasMoneyOf(on, address)]); return { tokens, gas }; };
  const refresh = async (address: Hex) => { const mine = await casesOf(on, address); setCases(mine); setRecord({ who: address, cases: mine }); };

  const connect = (wallet: Wallet) => once('Waiting for your wallet.', async () => { const address = await accountOf(wallet); await switchTo(wallet, on); secret.current = null; setHasKey(false); setMe({ wallet, address, ...(await money(address)) }); await refresh(address); });
  useTyped({ who: setLook });
  useEffect(() => { if (!me) return; const p = me.wallet.provider, reset = () => { secret.current = null; setHasKey(false); setMe(null); setCases(null); setBad('Your wallet changed its account or network. Connect again.'); }; p.on?.('accountsChanged', reset); p.on?.('chainChanged', reset); return () => { p.removeListener?.('accountsChanged', reset); p.removeListener?.('chainChanged', reset); }; }, [me?.address, me?.wallet]);

  /** The signature makes the key. If the same wallet signs the same words differently, the key could never be made again, so it is refused. */
  const makeKey = () => once('Your wallet will ask you to sign the same message twice.', async () => {
    const words = inboxMessage(on.chain, on.contract), one = await sign(me!.wallet, me!.address, words), two = await sign(me!.wallet, me!.address, words);
    if (one !== two) throw new Error('This wallet signs the same message differently each time, so it could not open your tips later. Please use another wallet.'); secret.current = inboxSecretFrom(fromHex(one)); setHasKey(true);
  });
  /** Rehearse for free, then send, then wait until it is on the chain. */
  async function transact(words: string, to: Hex, data: Hex): Promise<Hex> {
    if (to === on.contract) { const no = await attempt(on, me!.address, data); if (no) throw new Error(no); }
    setDoing(`${words} Confirm it in your wallet.`); const hash = await send(me!.wallet, on, me!.address, to, data); setDoing(`${words} Waiting for BNB Chain.`);
    const ok = await landed(on, hash); if (ok === undefined) throw new Error('BNB Chain has not shown it yet. Look in your wallet before you try again.'); if (!ok) throw new Error('BNB Chain refused it. Nothing changed.'); return hash;
  }
  const mint = () => once('Getting Practice USDT.', async () => { await transact('Getting 100 Practice USDT.', on.token, encodeFunctionData({ abi: TOKEN, functionName: 'mint', args: [me!.address, parseEther('100')] })); setMe({ ...me!, ...(await money(me!.address)) }); setDone({ words: 'You have 100 more Practice USDT.' }); });

  const openCase = (f: { title: string; text: string; reward: number; closes: string; decide: string }) => once('Checking.', async () => {
    const reward = parseEther(String(f.reward)); if (me!.tokens < reward) throw new Error('TransferFromFailed');
    if ((await allowanceOf(on, me!.address)) < reward) await transact(`Allowing the contract to take ${usdt(reward)} ${on.tokenName}, and no more.`, on.token, encodeFunctionData({ abi: TOKEN, functionName: 'approve', args: [on.contract, reward] }));
    const hash = await transact('Locking the reward.', on.contract, encodeFunctionData({ abi: OFFRECORD, functionName: 'openCase', args: [reward, endOf(f.closes), endOf(f.decide), toHex(x25519.getPublicKey(secret.current!)), stringToHex(`${f.title.trim()}\n${f.text.trim()}`)] }));
    setMe({ ...me!, ...(await money(me!.address)) }); await refresh(me!.address); setDone({ words: 'Your case is open, and the reward is locked.', hash });
  });
  const approve = (c: Whole, tip: SealedTip) => once('Checking.', async () => { const hash = await transact('Approving this tip.', on.contract, encodeFunctionData({ abi: OFFRECORD, functionName: 'approve', args: [tip.id] })); await refresh(me!.address); setDone({ words: `Tip ${tip.id} in case ${c.id} is approved. Its writer has 90 days to claim.`, hash }); });
  const takeBack = (c: Whole) => once('Checking.', async () => { const hash = await transact('Taking the reward back.', on.contract, encodeFunctionData({ abi: OFFRECORD, functionName: 'returnReward', args: [c.id] })); setMe({ ...me!, ...(await money(me!.address)) }); await refresh(me!.address); setDone({ words: `The reward of case ${c.id} is back in your wallet.`, hash }); });
  const lookUp = (e: FormEvent) => { e.preventDefault(); const who = look.trim(); if (!isAddress(who, { strict: false })) { setBad('That is not a BNB Chain address. It starts with 0x and has 42 characters.'); return; } void once('Reading BNB Chain.', async () => setRecord({ who, cases: await casesOf(on, who) })); };

  const tx = (hash: Hex) => <a href={`${on.explorer}/tx/${hash}`} target="_blank" rel="noreferrer">See the transaction</a>;
  return (
    <>
      <section className="sheet night-sheet" aria-labelledby="wallet-title">
        <h2 id="wallet-title">Your wallet</h2>
        {!me ? <>
          {wallets.length ? <><p>Choose the wallet that will hold and pay the reward.</p><p className="row">{wallets.map((w) => <button key={w.id} type="button" onClick={() => connect(w)} disabled={!!doing}>Connect {w.name}</button>)}</p></> : <p>No browser wallet found. Open this page in a browser with a BNB Chain wallet, such as MetaMask or Rabby. You can read any company’s public record below without one.</p>}
          <p className="row"><button type="button" id="see-sample" className={wallets.length ? 'quiet' : undefined} onClick={onSample} disabled={!!doing}>Look around with sample data</button></p>
          {!on.near && <p className="hint">This is the test network. The money is Practice USDT, which is free, and you need a little test BNB for fees.</p>}
        </> : <>
          <dl className="facts-row"><div><dt>Company</dt><dd>{short(me.address)}</dd></div><div><dt>{on.tokenName}</dt><dd>{usdt(me.tokens)}</dd></div><div><dt>{on.near ? 'BNB' : 'Test BNB'} for fees</dt><dd>{(Number(me.gas) / 1e18).toFixed(4)}</dd></div></dl>
          {!on.near && <p className="row"><button type="button" className="quiet" onClick={mint} disabled={!!doing}>Get 100 Practice USDT</button></p>}
          {!hasKey && <div className="note"><p><strong>Make your inbox key.</strong> Sign one message, twice. The signature makes the key that opens your tips, here in your browser. It moves no money, and nothing is saved, so you do this on each visit.</p><p className="row"><button type="button" onClick={makeKey} disabled={!!doing}>Sign to open my inbox</button></p></div>}
        </>}
        <p role="status">{doing}</p>{bad && <p className="note bad" role="alert">{bad}</p>}{done && <p className="note" role="status">{done.words} {done.hash && tx(done.hash)}</p>}
      </section>
      {me && <CaseForm ready={hasKey && !doing} onOpen={openCase} mine={cases?.length ?? 0} />}
      {me && cases && cases.length > 0 && <section aria-labelledby="cases-title" className="cases"><h2 id="cases-title">Your cases</h2>{cases.map((c) => <CaseSheet key={c.id} c={c} secret={hasKey ? secret.current : null} busy={!!doing} onApprove={(t) => approve(c, t)} onReturn={() => takeBack(c)} />)}</section>}
      <section className="sheet paper last-sheet" aria-labelledby="record-title">
        <h2 id="record-title">Public record</h2><p>How a company behaved is on BNB Chain for anyone to count. Look before you write to one.</p>
        <form onSubmit={lookUp} className="field"><label htmlFor="who">Company address</label><div className="row grow"><input type="text" id="who" className="mono" autoComplete="off" spellCheck={false} placeholder="0x…" value={look} onChange={(e) => setLook(e.target.value)} /><button type="submit" disabled={!!doing}>Look it up</button></div></form>
        {!me && <p role="status" className="hint">{doing}</p>}
        {record && <PublicRecord {...record} />}
      </section>
    </>
  );
}

function CaseForm({ ready, onOpen, mine }: { ready: boolean; onOpen: (f: { title: string; text: string; reward: number; closes: string; decide: string }) => void; mine: number }) {
  const [title, setTitle] = useState(''), [text, setText] = useState(''), [reward, setReward] = useState(String(MIN_REWARD)), [closes, setCloses] = useState(() => isoDay(7)), [decide, setDecide] = useState(() => isoDay(14)), [shown, setShown] = useState(0);
  useEffect(() => { if (mine > shown) { setTitle(''); setText(''); } setShown(mine); }, [mine]);
  const n = Number(reward), wrong = [...title].length > MAX_TITLE || bytes(text) > MAX_TEXT ? 'Shorten the text.' : !title.trim() || !text.trim() ? 'Write a title and what you want to know.' : !(n >= MIN_REWARD && n <= MAX_REWARD) ? `The reward must be from ${MIN_REWARD} to ${MAX_REWARD}.` : !(endOf(closes) > Date.now() / 1000 && endOf(decide) > endOf(closes)) ? 'You must decide after tips close.' : '';
  return (
    <section className="sheet paper" aria-labelledby="new-title">
      <h2 id="new-title">Open a case</h2>
      <form onSubmit={(e) => { e.preventDefault(); if (ready && !wrong) onOpen({ title, text, reward: n, closes, decide }); }}>
        <div className="field"><label htmlFor="title">Title</label><input type="text" id="title" autoComplete="off" value={title} onChange={(e) => setTitle(e.target.value.replace(/\n/g, ' '))} aria-describedby="title-count" /><p className="count" id="title-count">{[...title].length} of {MAX_TITLE} characters</p></div>
        <div className="field"><label htmlFor="text">What you want to know</label><p className="hint" id="text-hint">Everyone can read this, for good. Don’t name a private person.</p><textarea id="text" rows={6} value={text} onChange={(e) => setText(e.target.value)} aria-describedby="text-hint text-count" /><p className="count" id="text-count">{bytes(text).toLocaleString('en-GB')} of {MAX_TEXT.toLocaleString('en-GB')} bytes</p></div>
        <div className="three"><div className="field"><label htmlFor="reward">Reward, {MIN_REWARD} to {MAX_REWARD} {on.tokenName}</label><input type="number" id="reward" min={MIN_REWARD} max={MAX_REWARD} step="any" inputMode="decimal" value={reward} onChange={(e) => setReward(e.target.value)} /></div><div className="field"><label htmlFor="closes">Tips close</label><input type="date" id="closes" value={closes} onChange={(e) => setCloses(e.target.value)} /></div><div className="field"><label htmlFor="decide">Decide by</label><input type="date" id="decide" value={decide} onChange={(e) => setDecide(e.target.value)} /></div></div>
        <p className="note bad">Once you approve a tip, you can’t take the reward back unless nobody claims it for 90 days.</p>
        <p><button type="submit" disabled={!ready || !!wrong}>Lock the reward and open the case</button></p>
        <p className="hint">{wrong || (ready ? 'Your wallet asks twice: once to allow this exact amount, and once to lock it.' : 'Make your inbox key first.')} Our tip page lists a case once we have read it, so that it never shows one that hunts for a private person.</p>
      </form>
    </section>
  );
}

function CaseSheet({ c, secret, busy, onApprove, onReturn }: { c: Whole; secret: Uint8Array | null; busy: boolean; onApprove: (t: SealedTip) => void; onReturn: () => void }) {
  const [tips, setTips] = useState<Read[] | null>(null), [bad, setBad] = useState(''), [asking, setAsking] = useState(0), f = c.facts;
  const [turn, setTurn] = useState(0);
  useEffect(() => { let over = false; if (!f.tipCount) { setTips([]); return; }
    tipsOf(on, c.id, f.tipCount).then((all) => { if (!over) { setBad(''); setTips(all.map((t) => ({ ...t, said: secret ? readTip(t, secret, c.id) : undefined }))); } }, () => { if (!over) setBad('BNB Chain did not answer. Try again in a minute.'); });
    return () => { over = true; }; }, [c, secret, turn]);
  return (
    <article className="sheet paper" aria-labelledby={`case-${c.id}`} data-case={c.id}>
      <div className="case-top"><h3 id={`case-${c.id}`}>Case {c.id}: {c.title}</h3><span className={f.state === State.Paid ? 'tag' : 'tag dull'}>{stateWord(c)}</span></div>
      <p className="mono small-print">{usdt(f.reward)} {on.tokenName} · {f.state === State.Approved ? `claim by ${day(f.claimBy)}` : `tips close ${day(f.tipsClose)} · decide by ${day(f.decideBy)}`} · {f.tipCount} {f.tipCount === 1 ? 'tip' : 'tips'}</p>
      {bad && <p className="note bad">{bad}</p>}
      {!secret && f.tipCount > 0 && <p className="hint">Sign to open your inbox, and the tips open here.</p>}
      {secret && tips && tips.length > 0 && <ol className="inbox">{tips.map((t) => (
        <li key={t.id} data-tip={t.id}>
          {!t.said ? <p className="hint">{when(t.facts.postedAt)} · <strong>Ignored: altered or copied</strong></p> : <>
            <p className="mono small-print">{when(t.facts.postedAt)} · Locked part: {t.said.locked ? 'yes' : 'no'}{f.approvedTip === t.id ? ' · Approved' : ''}</p>
            {t.said.message.includes('\n') || t.said.message.length > 140 ? <details><summary>{t.said.message.split('\n')[0].slice(0, 140)}</summary><blockquote>{t.said.message}</blockquote></details> : <blockquote>{t.said.message}</blockquote>}
            {t.said.opened && <div className="opened"><p className="hint">Opened when the tipster claimed</p><blockquote>{t.said.opened}</blockquote></div>}
            {t.said.locked && !t.said.opened && <p className="hint">The locked part is shut. {f.approvedTip === t.id ? 'It opens when the tipster claims.' : 'It opens only if you approve this tip and the tipster claims.'}</p>}
            {f.state === State.Open && Date.now() / 1000 <= f.decideBy && (asking === t.id ? <div className="note bad"><p>Approve this tip for {usdt(f.reward)} {on.tokenName}? You can’t take the reward back after this unless nobody claims it for 90 days.</p><p className="row"><button type="button" onClick={() => { setAsking(0); onApprove(t); }} disabled={busy}>Yes, approve it</button><button type="button" className="quiet" onClick={() => setAsking(0)}>Not yet</button></p></div> : <p><button type="button" className="quiet" onClick={() => setAsking(t.id)} disabled={busy}>Approve this tip</button></p>)}
          </>}
        </li>))}</ol>}
      {f.tipCount === 0 && f.state === State.Open && <p className="hint">No tips yet.</p>}
      <p className="row"><button type="button" className="quiet" onClick={() => setTurn(turn + 1)}>Check again</button>{canReturn(c) && <button type="button" onClick={onReturn} disabled={busy}>Take the reward back</button>}</p>
    </article>
  );
}
function readTip(t: SealedTip, secret: Uint8Array, caseId: number): Read['said'] {
  try { const o = open(fromHex(t.envelope), secret, { chainId: on.chain, contract: on.contract, caseId, claimKey: t.facts.claimKey, lockHash: t.facts.lockHash }), locked = o.lockedBox.length > 0; let opened: string | undefined; if (locked && !/^0x0*$/.test(t.facts.lockKey)) try { opened = unlock(o.lockedBox, fromHex(t.facts.lockKey)); } catch { opened = 'This part was damaged, and does not open.'; } return { message: o.message, locked, opened }; } catch { return undefined; }
}
function PublicRecord({ who, cases }: { who: Hex; cases: Whole[] }) {
  const paid = cases.filter((c) => c.facts.state === State.Paid), back = cases.filter((c) => c.facts.state === State.Returned), sum = (l: Whole[]) => usdt(l.reduce((n, c) => n + c.facts.reward, 0n));
  return (
    <div className="public-record"><p className="mono small-print">{who}</p>
      <dl className="counts"><div><dt>Cases opened</dt><dd>{cases.length}</dd></div><div><dt>Tips received</dt><dd>{cases.reduce((n, c) => n + c.facts.tipCount, 0)}</dd></div><div><dt>Rewards released</dt><dd>{paid.length} <small>{sum(paid)} {on.tokenName}</small></dd></div><div><dt>Rewards taken back</dt><dd>{back.length} <small>{sum(back)} {on.tokenName}</small></dd></div></dl>
      <p className="hint">Counted from {on.name} just now. A company can also approve a tip that it wrote itself, so a good record is a sign and not proof.</p></div>
  );
}

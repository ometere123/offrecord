'use client';
import { useRef, useState } from 'react';
import { ATTACKS, type Attack } from '../../../attacks';
import { nearKnows } from '../../../net/direct';
import { savedDay, trace } from '../../../saved';
import { clock, short } from '../../../words';

const Down = ({ from }: { from: string }) => <p className="hint">Live check unavailable, showing the saved answer from {savedDay(from)}.</p>;

/** The visitor's own browser asks NEAR's public page, without a key and without us in between. */
export function AskNear() {
  const { near } = trace, [asking, setAsking] = useState(false), [got, setGot] = useState<{ ordinary: string; private: string; at: string; live: boolean } | null>(null);
  async function ask() { setAsking(true); try { const [a, b] = await Promise.all([nearKnows(near.ordinary.address), nearKnows(near.private.address)]); setGot({ ordinary: a.found === 'found' ? `Found: ${a.word}` : 'Not found', private: b.found === 'found' ? `Found: ${b.word}` : 'Not found', at: clock(Date.now()), live: true }); } catch { setGot({ ordinary: near.ordinary.word === 'Not found' ? 'Not found' : `Found: ${near.ordinary.word}`, private: near.private.word === 'Not found' ? 'Not found' : `Found: ${near.private.word}`, at: '', live: false }); } setAsking(false); }
  return (
    <div className="paper sheet near">
      <dl className="record"><div><dt>An ordinary swap<small>{short(near.ordinary.address)}</small></dt><dd>{got?.ordinary ?? '…'}</dd></div><div><dt>A private swap<small>{short(near.private.address)}</small></dt><dd>{got ? got.private : '…'}</dd></div></dl>
      <p className="row"><button type="button" onClick={ask} disabled={asking}>{asking ? 'Asking NEAR…' : 'Ask NEAR now'}</button>{got && <span className="tag">{got.live ? `Live, ${got.at}` : 'Saved'}</span>}</p>
      <div role="status">{got && (got.live ? <p>{got.ordinary !== 'Not found' && got.private === 'Not found' ? 'NEAR’s public page finds the ordinary swap, and not the private one.' : 'That is not what we expected. Our claim page would stop here, or ask the tipster to wait.'}</p> : <Down from={near.asked} />)}</div>
      <p className="hint">We asked NEAR for both on {savedDay(near.made)}, and paid neither. This shows what NEAR’s public page gives away. It is not a payout. The claim page makes the same check before anyone signs.</p>
    </div>
  );
}

type Said = { word: string; live: boolean } | 'asking';
export function StealIt() {
  const [said, setSaid] = useState<Record<string, Said>>({}), [all, setAll] = useState(false), asking = useRef(new Map<string, Promise<void>>());
  /** One press, one question. A second press while the contract is still thinking waits for the same answer. */
  function run(a: Attack) { const now = asking.current.get(a.id) ?? ask(a).finally(() => asking.current.delete(a.id)); asking.current.set(a.id, now); return now; }
  async function runAll() { setAll(true); setSaid({}); for (const a of ATTACKS) await run(a); setAll(false); }
  async function ask(a: Attack) { setSaid((s) => ({ ...s, [a.id]: 'asking' })); let got: Said; try { got = { word: await a.run(), live: true }; } catch { got = { word: trace.attacks.answers[a.id as 'copy'], live: false }; } setSaid((s) => ({ ...s, [a.id]: got })); }
  return (<>
    <p className="all-six"><button type="button" onClick={runAll} disabled={all}>{all ? 'Trying all six…' : 'Try all six'}</button></p>
    <ul className="steal">{ATTACKS.map((a) => { const s = said[a.id], done = s && s !== 'asking'; return (
      <li key={a.id} className="paper" data-attack={a.id}>
        <button type="button" className="quiet" onClick={() => run(a)} disabled={s === 'asking'}>{a.button}</button>
        <div role="status" className="answer">{done ? <><p className="said">{s.word}</p><p className="hint">{a.why}</p><p><span className="tag">{s.live ? 'Live' : 'Saved'}</span></p>{!s.live && <Down from={trace.attacks.asked} />}</> : <p className="hint">{s === 'asking' ? 'Asking the contract…' : 'Not tried yet.'}</p>}</div>
      </li>); })}</ul>
  </>);
}

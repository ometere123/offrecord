'use client';
// A look around the desk with invented data, for anyone without a wallet. It is a picture that answers clicks: this file knows no wallet, no key and no network, and it saves nothing.
// A test fails if it ever loads anything but React and the invented company's name.
import { useState } from 'react';
import { PRACTICE } from '../../../practice-case';

const REWARD = `${PRACTICE.reward}.00 USDT`;
const TIPS = [
  { id: 1, message: 'The list was copied from the back office on a Sunday night. The same login was used twice, an hour apart.', locked: 'The login belongs to desk 14. The copy is still there, in a folder called spring-audit.' },
  { id: 2, message: 'Look at the agency that ran your March mailing. It had the whole list for a week.', locked: 'Its last invoice bills you for “list storage”. Ask what it stored, and where.' },
] as const;

/** Each step takes the keyboard along, because the button that was pressed is gone by then. */
const here = (e: HTMLElement | null) => e?.focus();

export function Sample({ onLeave }: { onLeave: () => void }) {
  const [asking, setAsking] = useState(0), [approved, setApproved] = useState(0), [claimed, setClaimed] = useState(false);
  return (
    <div className="sample">
      <div className="sample-bar"><p>Sample data. Nothing here is on BNB Chain.</p><button type="button" className="quiet small" onClick={onLeave}>Leave sample</button></div>
      <article className="sheet paper last-sheet" aria-labelledby="sample-title">
        <div className="case-top"><h2 id="sample-title" tabIndex={-1}>{PRACTICE.title}</h2><span className={claimed ? 'tag' : 'tag dull'}>{claimed ? 'Released' : approved ? 'Approved, waiting for the claim' : 'Open'}</span></div>
        <p className="mono small-print">{PRACTICE.company}, an invented company · {REWARD} · {TIPS.length} tips</p>
        <p>You are the company. The reward is locked, and these two sealed tips came in. Only you can read them. Approve the one that helps.</p>
        <ol className="inbox">{TIPS.map((t) => { const mine = approved === t.id; return (
          <li key={t.id} data-sample={t.id}>
            <p className="mono small-print">Tip {t.id} · Locked part: yes{mine ? ' · Approved' : ''}</p>
            <blockquote>{t.message}</blockquote>
            {!approved && <p className="hint">The locked part is shut. It opens only if you approve this tip and the tipster claims.</p>}
            {approved > 0 && !mine && <p className="hint">The locked part stays shut. You did not approve this tip.</p>}
            {!approved && (asking === t.id
              ? <div className="note bad"><p>Approve this tip for {REWARD}? You can’t take the reward back after this unless nobody claims it for 90 days.</p><p className="row"><button type="button" ref={here} onClick={() => { setAsking(0); setApproved(t.id); }}>Yes, approve it</button><button type="button" className="quiet" onClick={() => setAsking(0)}>Not yet</button></p></div>
              : <p><button type="button" className="quiet" onClick={() => setAsking(t.id)}>Approve this tip</button></p>)}
            <div role="status">
              {mine && !claimed && <p className="note"><strong>Approved, and the locked part is still shut.</strong> You can’t open it yourself. It opens when the tipster claims the reward.</p>}
              {mine && claimed && <><div className="opened" tabIndex={-1} ref={here}><p className="hint">Opened when the tipster claimed</p><blockquote>{t.locked}</blockquote></div><p>The contract released the reward and opened the locked part in the same step. You have your answer, and you still don’t know who wrote it.</p></>}
            </div>
            {mine && !claimed && <p><button type="button" ref={here} onClick={() => setClaimed(true)}>Show what happens after the claim</button></p>}
          </li>); })}</ol>
      </article>
    </div>
  );
}

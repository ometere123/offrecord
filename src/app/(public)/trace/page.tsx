import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { KEPT } from '../../../../cases.config';
import { cases, deployed, ORDINARY, PRIVATE, WAITING, type Payout } from '../../../saved';
import { NETWORKS } from '../../../settings';
import { Frame } from '../../../ui/frame';
import { Bar, Row } from '../../../ui/record';
import { AskNear, StealIt } from './live';
import './trace.css';

export const metadata: Metadata = { title: 'Trace | Offrecord' };
const paid = cases.cases.find((c) => c.case === KEPT.paid.caseId)!.transactions as Record<string, string>;
const Out = ({ to, children }: { to: string; children: ReactNode }) => <a href={to} target="_blank" rel="noreferrer">{children}</a>;
const Waiting = () => <span className="waiting">{WAITING}</span>;
const tx = (hash: string) => `${NETWORKS[56].explorer}/tx/${hash}`;

function Side({ title, how, p, children }: { title: string; how: string; p: Payout | null; children: ReactNode }) {
  return (
    <section className="paper side" aria-label={title}>
      <div className="side-top"><h3>{title}</h3><p className="hint">{how}</p></div>
      <dl className="record">
        <Row name="Reward">{p ? `${p.reward} USDT` : <Waiting />}</Row><Row name="Locked">{p ? <Out to={tx(p.opened)}>See it</Out> : <Waiting />}</Row><Row name="Approved">{p ? <Out to={tx(p.approved)}>See it</Out> : <Waiting />}</Row><Row name="Released">{p ? <Out to={tx(p.released)}>See it</Out> : <Waiting />}</Row>
        {children}
      </dl>
    </section>
  );
}
/** One hop of the way, and the two columns that matter. */
function Hop({ n, name, mark, can, cannot }: { n: number; name: string; mark: ReactNode; can: ReactNode; cannot: ReactNode }) {
  return <li><div className="hop-name"><span className="mono">{n}</span><h3>{name}</h3>{mark}</div><div><h4>What you can see</h4><div>{can}</div></div><div><h4>What you can’t</h4><div>{cannot}</div></div></li>;
}
const Practice = () => <span className="tag night">Practice</span>, Later = () => <span className="tag night">{WAITING}</span>;

export default function Trace() {
  return (
    <Frame here="/trace">
      <div className="wrap">
        <div className="head"><h1>Find the tipster.</h1><p className="lead">Both rewards are on the public record. One is paid the ordinary way, and one through Offrecord. Start from the money and try to reach a person.</p>
          <p className="marks"><span><b className="tag night">Live</b> asked just now</span><span><b className="tag night">Saved</b> an earlier answer, with its date</span><span><b className="tag night">Practice</b> on the public test network</span></p></div>

        <section aria-labelledby="two"><h2 id="two" className="unseen">Two rewards, side by side</h2>
          <div className="two">
            <Side title="Case 1" how="Paid the ordinary way" p={ORDINARY}><Row name="Paid to">{ORDINARY ? <Out to={`${NETWORKS[56].explorer}/address/${ORDINARY.payTo}`}>A wallet you can open</Out> : 'A wallet you can open and read'}</Row><Row name="Next hop">Everything that wallet ever did</Row><Row name="Name">One slip away</Row></Side>
            <Side title="Case 2" how="Paid by Offrecord" p={PRIVATE}><Row name="Paid to">{PRIVATE ? <Out to={`${NETWORKS[56].explorer}/address/${PRIVATE.payTo}`}>A one-time NEAR address</Out> : 'A one-time NEAR address'}</Row><Row name="Next hop"><a href="#near">Ask NEAR</a></Row><Row name="Name" className="payee"><Bar hides="Blacked out" /></Row></Side>
          </div>
          {!PRIVATE && <p className="soft">No real money has moved yet, so these rows are empty on purpose. The links appear here after our own first payouts on BNB Chain.</p>}
        </section>

        <section id="near" className="part" aria-labelledby="near-title"><h2 id="near-title">Ask NEAR about both kinds of swap</h2><p className="lead">NEAR has a public page that looks up any swap. Your browser asks it about two: an ordinary one and a private one.</p><AskNear /></section>

        <section className="part" aria-labelledby="hops"><h2 id="hops">Follow case {PRIVATE ? 2 : KEPT.paid.caseId}, one hop at a time</h2><p className="lead">{PRIVATE ? 'Every link is a real transaction.' : `Until the first real payout, hops 1 to 3 show practice case ${KEPT.paid.caseId} on the test network. It is the same contract.`}</p>
          <ol className="hops">
            <Hop n={1} name="The company locks the reward" mark={PRIVATE ? null : <Practice />} can={<Out to={PRIVATE ? tx(PRIVATE.opened) : paid['Case opened, reward locked']}>The company, the amount and the dates</Out>} cannot="Nothing is hidden here. The company is public." />
            <Hop n={2} name="A sealed tip arrives, and is approved" mark={PRIVATE ? null : <Practice />} can={<><Out to={PRIVATE ? tx(PRIVATE.approved) : paid['Tip approved']}>The approval, and when</Out>. Every sealed tip has the same size.</>} cannot="What it says, who wrote it, and from which internet address. The transaction was sent by our relay." />
            <Hop n={3} name="The contract releases the reward" mark={PRIVATE ? null : <Practice />} can={<Out to={PRIVATE ? tx(PRIVATE.released) : paid['Reward released']}>The amount, the time and a one-time address</Out>} cannot="Whose claim it was. The key that signed it was made for one tip and is never used again." />
            <Hop n={4} name="NEAR swaps it" mark={PRIVATE ? null : <Later />} can="That money reached NEAR." cannot={<>Where it goes next. <a href="#near">NEAR’s public page does not find a private swap</a>. NEAR itself can see it, and may share its records with authorities.</>} />
            <Hop n={5} name="Zcash pays the new address" mark={PRIVATE ? null : <Later />} can={PRIVATE?.zcash ? <Out to={`https://mainnet.zcashexplorer.app/transactions/${PRIVATE.zcash}`}>The Zcash transaction, which we give you</Out> : 'The Zcash transaction. We will give you its link, which a stranger would not have.'} cannot="Who received it. Zcash hides the receiver and the amount." />
            <Hop n={6} name="It arrived" mark={PRIVATE ? null : <Later />} can={PRIVATE?.viewingKey ? <>The payment itself, with this viewing key of a wallet made for this demo: <code className="key">{PRIVATE.viewingKey}</code></> : <>The payment itself. We will publish the viewing key of a wallet made for this demo. Anyone can load it into a watch-only wallet such as <Out to="https://github.com/cake-tech/zkool2">Zkool</Out>.</>} cannot="In a real case, nobody but the tipster can see this. A viewing key can’t spend." />
          </ol>
        </section>

        <section id="steal" className="part" aria-labelledby="steal-title"><h2 id="steal-title">Try to steal it</h2><p className="lead">Six real attacks on <Out to={`${NETWORKS[97].explorer}/address/${deployed.offrecord.address}`}>our contract</Out> on the test network. They are free test calls: nothing is sent, and the contract answers for itself.</p><StealIt /></section>
        <p className="part-end"><a href="/proof#limits">All limits</a></p>
      </div>
    </Frame>
  );
}

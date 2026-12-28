import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { LIMITS, THREATS, WHO } from '../../../facts';
import { DIRECT, FLOWS } from '../../../net/flows';
import { cases, deployed, devices, gate1, ORDINARY, PRIVATE, ROBOT, robotWords, ROUTES, savedDay, TESTS, WAITING } from '../../../saved';
import { sourceAt, COMMIT, NETWORKS, SOURCE } from '../../../settings';
import { Frame } from '../../../ui/frame';
import { Table } from '../../../ui/table';

export const metadata: Metadata = { title: 'Proof | Offrecord' };
const on = NETWORKS[97];
const Out = ({ to, children }: { to: string; children: ReactNode }) => <a href={to} target="_blank" rel="noreferrer">{children}</a>;
const host = (h: readonly string[]) => h.map((x) => new URL(x).hostname).filter((x, i, all) => all.indexOf(x) === i).join(', ');
const speed = (s: { runs: number; failed: number; middle: number; worst: number } | null) => (s ? `${s.middle} s, worst ${s.worst} s, ${s.failed} of ${s.runs} failed` : 'Not measured');

export default function Proof() {
  return (
    <Frame here="/proof">
      <div className="wrap">
        <div className="head"><h1>Don’t take our word for it.</h1><p className="lead">What is real, what is simulated, who can see what, and what can still go wrong. Every number here comes from a saved file in our code.</p>
          <nav className="contents" aria-label="On this page"><a href="#real">Real or simulated</a><a href="#transactions">Transactions</a><a href="#who">Who can see what</a><a href="#threats">Threat model</a><a href="#routing">Routing report</a><a href="#tests">Tests</a><a href="#limits">Limits</a><a href="#code">The code</a></nav></div>

        <section id="real"><h2>Real or simulated</h2>
          <Table name="Real or simulated" head={['Part', 'Today', 'What that means']} rows={[
            ['The contract', 'Real, on a public test network', 'It locks and releases Practice USDT. The money is worth nothing, and the rules are the real ones.'],
            ['Sealing a tip', 'Real', 'Your browser seals it. The relay forwards 2,048 sealed bytes. In practice our server also holds the company key and can read the tip.'],
            ['The private line', 'Real', 'Tip and Claim send everything through the Nym network, or not at all.'],
            ['The practice company', 'Played by our server', 'Harbour Exchange is invented. Our server holds its key, so it can read practice tips.'],
            ['NEAR’s signed private quotes', 'Real, never paid', 'NEAR signs them, and our page checks the signature. No money has gone through one yet.'],
            ['The swap to private ZEC', 'Simulated on the test network', 'NEAR has no test network. The page says “Simulated” at that step.'],
            ['A payout with real money', PRIVATE ? 'Real' : WAITING, PRIVATE ? 'See the transactions below.' : 'The plan is 5 USDT of our own money on BNB Chain. Nothing has been paid yet.'],
          ]} /></section>

        <section id="transactions" className="part"><h2>Transactions</h2><p className="lead">All on {on.name}. The links open BscScan.</p>
          <Table name="Contracts" head={['Contract', 'Address', 'Source']} rows={[['Offrecord', <Out key="a" to={`${on.explorer}/address/${deployed.offrecord.address}`}>{deployed.offrecord.address}</Out>, <Out key="b" to={`https://repo.sourcify.dev/97/${deployed.offrecord.address}`}>Verified on Sourcify</Out>], ['Practice USDT', <Out key="a" to={`${on.explorer}/address/${deployed.practiceUsdt.address}`}>{deployed.practiceUsdt.address}</Out>, <Out key="b" to={`https://repo.sourcify.dev/97/${deployed.practiceUsdt.address}`}>Verified on Sourcify</Out>]]} />
          <h3>Cases we opened</h3>
          <Table name="Cases" head={['Case', 'What it is for', 'Transactions']} rows={cases.cases.map((c) => [`Case ${c.case}, ${c.reward}`, c.about, <span key="t">{Object.entries(c.transactions).map(([n, u], i) => <span key={u}>{i > 0 && ' · '}<Out to={u!}>{n}</Out></span>)}</span>])} />
          <h3>Payouts with real money</h3><p>{ORDINARY || PRIVATE ? '' : `${WAITING}.`}</p></section>

        <section id="who" className="part"><h2>Who can see what</h2><Table name="Who can see what" mark head={WHO.head} rows={WHO.rows} /><p className="soft">{WHO.note}</p></section>

        <section id="threats" className="part"><h2>Threat model</h2><Table name="Threat model" head={THREATS.head} rows={THREATS.rows} /></section>

        <section id="routing" className="part"><h2>Routing report</h2><p className="lead">Everything that a tipster’s page sends, and the way it goes.</p>
          <h3>Through Nym</h3><Table name="Through Nym" head={['What the page does', 'To', 'What that server learns']} rows={Object.values(FLOWS).map((f) => [f.does, host(f.hosts), f.tells])} />
          <h3>Direct connections that remain, and why</h3><Table name="Direct connections" head={['What happens', 'To', 'Why']} rows={DIRECT.map((d) => [d.does, d.to, d.why])} />
          <h3>Runs on real devices</h3><p className="soft">The practice line on this site, from start to finish, over the real Nym network. We ran it by hand on our own devices. A time that nobody measured is not shown.</p>
          <Table name="Runs on real devices" head={['Device', 'Date', 'Line opened after', 'Result']} rows={devices.runs.map((r) => [r.device, savedDay(r.date), r.opened, r.result])} />
          <p className="soft">Before the site was finished, we tested only the line itself, on a test page, {savedDay(gate1.date)}. The runs that failed are here too.</p>
          <Table name="Gate 1 runs" head={['Device', 'Line opened after', 'Through Nym', 'Direct calls']} rows={gate1.runs.map((r) => [r.device, r.opened, r.through, r.direct])} />
          <h3>Speed, with Nym and without</h3><p>Each flow uses its first attempt per journey. Missing attempts count as failures. Times show the median and worst successful attempt.</p>
          {ROUTES.length ? ROUTES.map((r) => <div key={r.date + r.device}><p className="soft">{r.device}, {savedDay(r.date)}. The line opened in {r.opened.middle} s, worst {r.opened.worst} s, and {r.opened.failed} of {r.opened.runs} did not open. An outside service saw {r.outside.nym} with Nym and {r.outside.direct} without.</p><Table name="Speed" head={['Flow', 'Through Nym', 'Direct']} rows={r.speeds.map((s) => [s.flow, speed(s.nym), speed(s.direct)])} /></div>) : <p className="soft">Not measured yet. These numbers come from <code>npm run report</code>, over the real Nym network. We will not show any before that run.</p>}
        </section>

        <section id="tests" className="part"><h2>Tests</h2>
          {TESTS.ran ? <><p className="lead">{TESTS.passed} passed and {TESTS.failed} failed on {savedDay(TESTS.ran)}, in {TESTS.browsers!.join(' and ')}. {TESTS.commit ? 'Tested revision ' + TESTS.commit : 'Historical run. Revision unknown.'}</p><div className="plain">{TESTS.list!.map((g) => <div key={g.group}><h3>{g.group}</h3>{g.tests.map((t) => <p key={t}>{t}</p>)}</div>)}</div></> : <p className="lead">The saved result of the last full run goes here.</p>}
          <p className="soft">The browser tests run the real pages, the real API code and the real contract on one computer. Nym’s network is played by a stand-in there, so these tests do not prove that a real Nym line opens. Only the runs on real devices above do.</p>
          <h3>A robot on the live practice line</h3><Table name="Robot runs" head={['Way', 'Result']} rows={[['Over the real Nym network', robotWords(ROBOT.real)], ['With a stand-in for Nym, so it checks our site and API but says nothing about Nym', robotWords(ROBOT['stand-in'])]]} />
          <h3>Run them yourself</h3><pre>npm ci{'\n'}npx playwright install --with-deps chromium webkit{'\n'}npm test</pre></section>

        <section id="limits" className="part"><h2>Limits</h2><div className="plain">{LIMITS.map(([t, d]) => <div key={t}><h3>{t}</h3><p>{d}</p></div>)}</div></section>

        <section id="code" className="part part-end"><h2>The code</h2><p>{COMMIT ? <>This page was built from commit <Out to={`${SOURCE}/commit/${COMMIT}`}><code>{COMMIT.slice(0, 12)}</code></Out>. </> : null}All of it is open on <Out to={sourceAt()}>GitHub</Out>, under the MIT licence.</p></section>
      </div>
    </Frame>
  );
}

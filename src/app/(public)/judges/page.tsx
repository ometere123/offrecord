import type { Metadata } from 'next';
import { deployed } from '../../../saved';
import { NETWORKS, SOURCE } from '../../../settings';
import { PATHS, TRACKS } from '../../../tracks';
import { Frame } from '../../../ui/frame';
import { Table } from '../../../ui/table';

export const metadata: Metadata = { title: 'For judges | Offrecord' };
const at = process.env.VERCEL_GIT_COMMIT_SHA ?? 'HEAD';
const out = (raw: string, to = raw.replace('code:', `${SOURCE}/blob/${at}/`)) => (to.startsWith('https:') ? { href: to, target: '_blank', rel: 'noreferrer' } : { href: to });

export default function Judges() {
  return (
    <Frame here="/judges">
      <div className="wrap">
        <div className="head"><h1>For judges</h1><p className="lead">Companies pay rewards for tips, but collecting one means giving a name. Offrecord locks the reward in public, takes the tip sealed, and pays it out as private ZEC. Pick the time you have.</p></div>
        <ol className="ways" aria-label="Three ways in">{PATHS.map((p) => <li key={p.time} className="paper"><p className="big-time">{p.time}</p><h2>{p.title}</h2><ol className="does">{p.does.map((d) => <li key={d}>{d}</li>)}</ol><a className="button" href={p.to}>{p.button}</a></li>)}</ol>
        <p className="soft after">The contract: <a {...out(`${NETWORKS[97].explorer}/address/${deployed.offrecord.address}`)}>{deployed.offrecord.address}</a> on {NETWORKS[97].name}. What is real and what is simulated is listed on <a href="/proof#real">Proof</a>.</p>
        {TRACKS.map((t) => <section key={t.id} id={t.id} className="part"><h2>{t.name}</h2><p className="lead">{t.lead}</p><Table name={`${t.name} track`} head={['Judged on', 'What we did', 'Check it']} rows={t.rows.map((r) => [r.on, <>{r.did}{r.waits && <span className="waits">Still to come: {r.waits}.</span>}</>, <a key="l" {...out(r.to)}>{r.link}</a>])} /></section>)}
        <p className="part-end soft">A hackathon build. Not audited. The companies and cases are invented, and the money is our own.</p>
      </div>
    </Frame>
  );
}

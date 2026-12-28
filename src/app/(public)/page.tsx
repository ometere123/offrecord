// Home. The hero is "The window": someone in there knows, and the bar covers their face.
import { PRIVATE } from '../../saved';
import { HIDDEN_BY } from '../../settings';
import { Frame } from '../../ui/frame';
import { Bar, ExampleRecord, Row } from '../../ui/record';
import { Start } from './start';
import './home.css';

/** One picture, two crops: tall for phones, wide for everything else. All of them are our own renders, see /design. */
const Shot = ({ name, alt }: { name: string; alt: string }) => {
  const tall = '(max-width: 899px), (orientation: portrait)';
  return (
    <picture>
      <source media={tall} type="image/avif" srcSet={`/img/${name}-tall.avif`} /><source media={tall} srcSet={`/img/${name}-tall.webp`} /><source type="image/avif" srcSet={`/img/${name}-wide.avif`} />
      <img src={`/img/${name}-wide.webp`} alt={alt} fetchPriority="high" />
    </picture>
  );
};
const STEPS = [
  ['The company locks the reward.', 'The money leaves its hands before you write a word.'],
  ['You send a sealed tip.', 'It is sealed in your browser. You get a code, and nothing else to keep.'],
  ['The company approves one.', 'After that it can’t take the reward back, unless nobody claims it for 90 days.'],
  ['You claim with your code.', 'From any device. The contract pays, and private ZEC goes to a new address.'],
] as const;

const WHO = [
  ['/tip', 'I know something', 'Send a sealed tip. No name, no account.'],
  ['/claim', 'I have a code', 'See if you were approved, and get paid.'],
  ['/desk', 'I run a company', 'Lock a reward and read what comes in.'],
] as const;

export default function Home() {
  return (
    <Frame here="/">
      <section className="hero" data-hero aria-labelledby="hero">
        <div className="view"><div className="block">
          <Shot name="window" alt="An office block at night. One window is lit, and a person stands behind the curtain. A black bar covers their face." />
          <div className="room room-1"><Shot name="window-1" alt="" /></div><div className="room room-2"><Shot name="window-2" alt="" /></div><div className="room room-3"><Shot name="window-3" alt="" /></div>
          <div className="off" aria-hidden="true" /><i className="face" aria-hidden="true" />
        </div></div>
        <div className="wrap"><div className="words">
          <h1 id="hero"><span>The reward is on the record.</span> <span>You’re off it.</span></h1>
          <p className="line">Companies lock a reward in public. You send what you know, sealed. You get paid without giving a name.</p>
          <p className="row"><a className="button" href="/tip?line=practice">Try it free (4 minutes)</a><a className="button quiet" href="/trace">{PRIVATE ? 'Follow a real payout' : 'Try to find the tipster'}</a></p>
        </div></div>
        <Start />
      </section>

      <section className="part lined" aria-labelledby="who"><div className="wrap">
        <h2 id="who">Which one are you?</h2>
        <ul className="who">{WHO.map(([to, title, text]) => <li key={to}><a href={to}><h3>{title}</h3><p>{text}</p><i aria-hidden="true" /></a></li>)}</ul>
        <p className="more judging">Judging this? <a href="/judges">Start here</a></p>
      </div></section>

      <section className="part" aria-labelledby="problem"><div className="wrap split">
        <h2 id="problem">The reward is public. So is whoever collects it.</h2>
        <div className="story"><p>Zac knows who sold the customer list.</p><p>To collect the reward, Zac must give a name or a wallet, and either one points straight back.</p><p className="end">So Zac says nothing.</p></div>
      </div></section>

      <section className="part lined" aria-labelledby="how"><div className="wrap">
        <h2 id="how">How it works</h2>
        <ol className="steps">{STEPS.map(([title, text], i) => <li key={title}><span className="mono" aria-hidden="true">{i + 1}</span><h3>{title}</h3><p>{text}</p></li>)}</ol>
      </div></section>

      <section className="part" aria-labelledby="see"><div className="wrap">
        <h2 id="see">Everything is on the record, except you.</h2>
        <div className="pair">
          <div><h3>What the record shows</h3><div className="paper"><ExampleRecord /></div></div>
          <div><h3>What it doesn’t show</h3><div className="paper"><dl className="record hidden-facts" aria-label="What the record does not show">{['Your name', 'Your usual wallet', 'What the tip says', 'Which Zcash address was paid'].map((f) => <Row key={f} name={f} className="payee"><Bar hides="Not shown" /></Row>)}</dl></div></div>
        </div>
        <p className="more"><a href="/proof#who">Who can see what</a></p>
      </div></section>

      <section className="part lined" aria-labelledby="why"><div className="wrap">
        <h2 id="why">Why you can believe it</h2>
        <div className="cards">
          <div><p className="tag ok">Checked on BNB Chain</p><h3>The money is locked first</h3><p>The contract holds the reward before the first tip arrives. It has no owner and no pause button.</p></div>
          <div><p className="tag ok">Checked on BNB Chain</p><h3>Nobody can redirect it</h3><p>Your signature names where the money goes. Change the address, and the contract refuses.</p></div>
          <div><p className="tag night">You still have to trust</p><h3>The company, and our page host</h3><p>The company has to judge fairly. Vercel sees your internet address when the page loads{HIDDEN_BY && `, unless you use ${HIDDEN_BY}`}.</p></div>
        </div>
        <p className="more"><a href="/proof#limits">All limits</a></p>
      </div></section>

      <section className="part close" aria-labelledby="try"><div className="wrap"><h2 id="try">Be Zac for four minutes.</h2><p>Use invented details. Our server can read practice tips. The ZEC swap is simulated.</p><p className="row"><a className="button" href="/tip?line=practice">Try it free (4 minutes)</a></p></div></section>
    </Frame>
  );
}

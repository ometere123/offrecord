// One table for each track: what it is judged on, what we did, and where to check it. JUDGES.md prints the same. "waits" marks what still needs a run with real money or on a real device.
import { PRIVATE, ROUTES } from './saved.ts';

const code = (f: string) => `code:${f}`; // A file in this repository. Each reader turns it into its own kind of link.
export type Track = { id: string; name: string; lead: string; rows: { on: string; did: string; to: string; link: string; waits?: string }[] };
export const TRACKS: Track[] = [
  { id: 'zec', name: 'ZEC', lead: 'A new reason to hold ZEC: getting paid when you can’t give a name.', rows: [
    { on: 'Working flow', did: 'Lock, sealed tip, approval and claim work on the test network, from a clean browser with only the code. The swap to private ZEC is simulated there.', to: '/tip?line=practice', link: 'Practice line', waits: PRIVATE ? undefined : 'The first real payout to a private ZEC address' },
    { on: 'ZEC adoption', did: 'Every tipster needs a new Zcash wallet before they can be paid. The claim page explains how to get one, and NoirWallet can hand over its address with one button.', to: '/claim', link: 'Claim' },
    { on: 'Value to BNB Chain', did: 'Public money, private people. Any BNB Chain project can open a case with a normal wallet.', to: '/desk', link: 'For companies' },
    { on: 'User experience', did: 'Nothing for a tipster to install or sign up for. One code is all there is to keep. It works on a phone 360 pixels wide, and by keyboard.', to: '/tip?line=practice', link: 'Practice line' },
    { on: 'Adoption potential', did: 'Reward schemes that need a name lose people like Zac. The contract is open to any company, and it has no owner.', to: '/#problem', link: 'The problem' },
  ] },
  { id: 'near', name: 'NEAR', lead: 'The amount and time are public on purpose. The secret is the person, and that is exactly what confidential intents hide.', rows: [
    { on: 'Originality', did: 'The contract pays a one-time address that the tipster’s own signature names. A private swap starts there. Our page checks NEAR’s signature on the quote, so our server can’t swap in its own address.', to: code('src/core/quote.ts'), link: 'quote.ts' },
    { on: 'A clear target user', did: 'Someone who knows something, is owed a reward, and can’t afford to be found.', to: '/#problem', link: 'Zac’s story' },
    { on: 'Production readiness', did: 'Before anyone signs, the page asks NEAR’s public page about two swaps. If it can find the private one, the claim stops. If a swap is refunded, the code alone can try again.', to: '/trace#near', link: 'Ask NEAR now', waits: PRIVATE ? undefined : 'One real private payout' },
    { on: 'What the design adds', did: 'NEAR hides where the money went. The contract proves that it was locked and paid. Nym hides where the tip came from. Take away one, and the tipster can be found or cheated.', to: '/proof#who', link: 'Who can see what' },
  ] },
  { id: 'nym', name: 'Nym', lead: 'A tipster’s location is as dangerous as their name.', rows: [
    { on: 'Flow coverage', did: 'Every request a tipster’s page makes after it has loaded goes through one file, over Nym, or it is not sent. There is no direct fallback.', to: code('src/net/net.ts'), link: 'net.ts' },
    { on: 'Routing report', did: 'Every flow, every direct connection that remains and why, and the blocked attempts. The runs that failed are listed too.', to: '/proof#routing', link: 'Routing report', waits: ROUTES.length ? undefined : 'Speeds over real Nym, on our own phone and laptop' },
    { on: 'Works on BNB Chain', did: 'Reading a case from two servers, posting a tip and claiming a reward all go to BNB Chain through Nym.', to: '/tip?line=practice', link: 'Practice line' },
    { on: 'BNB stack', did: 'One contract with no owner, tested against 19 attacks and 400 random moves. The network fees are paid by our relay, so the tipster needs no wallet.', to: code('contracts/Offrecord.sol'), link: 'Offrecord.sol' },
  ] },
];
export const PATHS = [
  { time: '1 minute', title: 'Try to find the tipster', does: ['Open Trace.', 'Press “Ask NEAR now”.', 'Try one of the six attacks on the live contract.'], to: '/trace', button: 'Open Trace' },
  { time: '5 minutes', title: 'Be the tipster', does: ['Open a private line and send a sealed tip. It is free, and needs no wallet.', 'Write down your code. The practice company approves you in about 15 seconds.', 'Claim with the code. The swap to ZEC is simulated.'], to: '/tip?line=practice', button: 'Try it free' },
  { time: '10 minutes', title: 'Check our work', does: ['Run the tests with three commands.', 'Read the routing report.', 'Check the contract on BscScan.'], to: '/proof', button: 'Open Proof' },
];

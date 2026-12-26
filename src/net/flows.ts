// Every request a tipster's page may make, by name, and the hosts each one may reach. net.ts refuses anything else.
import { API_ORIGIN, ECHO_ORIGIN, NEAR_ORIGIN, NETWORKS } from '../settings.ts';

const chain = [...NETWORKS[97].servers, ...NETWORKS[56].servers];
/** writes: the request changes something. It is never sent twice by itself. The page first looks whether the first one landed. */
type FlowRule = { does: string; hosts: readonly string[]; tells: string; writes?: true };
export const FLOWS = {
  health: { does: 'Prove that a new line works', hosts: [API_ORIGIN], tells: 'Someone asked if our API is up' },
  address: { does: 'Show my outside address, once, right after the line opens', hosts: [ECHO_ORIGIN], tells: 'Nothing else' },
  practice: { does: 'Open a practice case, testnet only', hosts: [API_ORIGIN], tells: 'Someone is trying the practice line', writes: true },
  readCase: { does: 'Read the case and the company’s key, from two servers', hosts: chain, tells: 'Someone, somewhere, read a public case' },
  sendTip: { does: 'Send a sealed tip', hosts: [API_ORIGIN], tells: '2,048 sealed bytes', writes: true },
  checkCode: { does: 'Check a code, from two servers', hosts: chain, tells: 'Someone looked up one tip' },
  quote: { does: 'Get a quote', hosts: [API_ORIGIN], tells: 'A new ZEC address, not who owns it', writes: true },
  privateRoute: { does: 'Check that the route is private', hosts: [NEAR_ORIGIN], tells: 'Interest in one deposit address' },
  sendClaim: { does: 'Send a signed claim', hosts: [API_ORIGIN], tells: 'A signed claim, public anyway', writes: true },
  payout: { does: 'Follow the payout', hosts: [API_ORIGIN], tells: 'Interest in one payout' },
  gas: { does: 'Ask for gas after a refund', hosts: [API_ORIGIN], tells: 'One payout was retried', writes: true },
  retry: { does: 'Send refunded USDT to a new quote', hosts: chain, tells: 'One payout was retried, public anyway', writes: true },
} as const satisfies Record<string, FlowRule>;
export type Flow = keyof typeof FLOWS;

/** Throws before anything is sent when the address is not on this flow's list. */
export function mayReach(flow: Flow, url: string): FlowRule {
  const rule: FlowRule | undefined = Object.hasOwn(FLOWS, flow) ? FLOWS[flow] : undefined; if (!rule) throw new TypeError(`Doorway: no flow is called ${flow}`);
  const u = new URL(url); if (u.protocol !== 'https:' || !rule.hosts.includes(u.origin) || u.username || u.password) throw new TypeError(`Doorway: ${flow} may not reach ${u.origin}`);
  return rule;
}
/** What a tipster's browser still does without Nym, and why. */
export const DIRECT = [
  { does: 'Load the page itself', to: 'Vercel, our page host', why: 'A browser must fetch the page before Nym can run. Vercel sees the visitor’s internet address and that this page was opened, before any private line exists.' },
  { does: 'Get Nym’s list of servers', to: 'validator.nymtech.net', why: 'Nym’s code needs the list before it can connect.' },
  { does: 'Connect to a Nym gateway', to: 'wss, port 9001 only', why: 'This is the way into the mixnet.' },
  { does: 'Everything on the company desk', to: 'Two BNB Chain servers and the company’s wallet', why: 'The company is public.' },
  { does: 'The live checks on Trace', to: 'Two BNB Chain servers and NEAR’s public status page', why: 'Trace shows public facts to anyone. No tipster needs it.' },
] as const;

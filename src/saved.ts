// Every number and link on the public pages comes from these saved files. If a file has nothing yet, the page says so.
import cases from '../docs/evidence/cases-97.json';
import deployed from '../docs/evidence/deploy-97.json';
import payouts from '../docs/evidence/payouts.json';
import routing from '../docs/evidence/routing.json';
import tests from '../docs/evidence/tests.json';
import trace from '../docs/evidence/trace.json';

export { cases, deployed, routing, tests, trace };
/** A real payout, on BNB Chain mainnet with our own money. Both are empty until one has happened. */
export type Payout = { date: string; reward: string; opened: string; approved: string; released: string; payTo: string; seconds: number; zcash?: string; zec?: string; viewingKey?: string };
export const { ordinary: ORDINARY, offrecord: PRIVATE } = payouts as { ordinary: Payout | null; offrecord: Payout | null };
export const WAITING = 'Waiting for the first real payout';
export const savedDay = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

// Every number and link on the public pages comes from these saved files. If a file has nothing yet, the page says so.
import cases from '../docs/evidence/cases-97.json' with { type: 'json' };
import deployed from '../docs/evidence/deploy-97.json' with { type: 'json' };
import gate1 from '../docs/evidence/gate1.json' with { type: 'json' };
import payouts from '../docs/evidence/payouts.json' with { type: 'json' };
import routing from '../docs/evidence/routing.json' with { type: 'json' };
import tests from '../docs/evidence/tests.json' with { type: 'json' };
import trace from '../docs/evidence/trace.json' with { type: 'json' };

export { cases, deployed, gate1, trace };
type Speed = { flow: string; nym: { runs: number; failed: number; middle: number; worst: number } | null; direct: { runs: number; failed: number; middle: number; worst: number } | null };
export type Routing = { date: string; device: string; outside: { nym: string; direct: string }; opened: { runs: number; failed: number; middle: number; worst: number }; speeds: Speed[]; blocked: Record<string, string> };
/** Real runs over Nym, one for each device. Empty until the owner has run them. */
export const ROUTES = routing.runs as Routing[];
export const TESTS = tests as { ran: string | null; commit?: string; passed?: number; failed?: number; browsers?: string[]; list?: { group: string; tests: string[] }[] };
/** A real payout, on BNB Chain mainnet with our own money. Both are empty until one has happened. */
export type Payout = { date: string; reward: string; opened: string; approved: string; released: string; payTo: string; seconds: number; zcash?: string; zec?: string; viewingKey?: string };
export const { ordinary: ORDINARY, offrecord: PRIVATE } = payouts as { ordinary: Payout | null; offrecord: Payout | null };
export const WAITING = 'Waiting for the first real payout';
export const savedDay = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

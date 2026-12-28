// Runs on our page host, never in a visitor's browser. Writes the case list into the page, the same list for everyone, refreshed every 60 seconds.
import 'server-only';
import type { Hex } from 'viem';
import { hexToString } from 'viem';
import { ask, read, State } from '../abi';
import { CASES } from '../../cases.config';
import type { Network } from '../settings';

export type ListedCase = { id: number; title: string; text: string; reward: string; tipsClose: number; decideBy: number; company: string };
async function one(on: Network, id: number): Promise<ListedCase | undefined> {
  const body = JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'eth_call', params: [{ to: on.contract, data: ask('getCase', [id]) }, 'latest'] });
  for (const server of on.servers) try {
    const r = await fetch(server, { method: 'POST', headers: { 'content-type': 'application/json' }, body, cache: 'force-cache', next: { revalidate: 60 }, signal: AbortSignal.timeout(6000) });
    const [c, brief] = read('getCase', ((await r.json()) as { result: Hex }).result), [title, ...rest] = hexToString(brief).split('\n');
    if (c.state !== State.Open || c.tipsClose <= Date.now() / 1000) return undefined;
    return { id, title: title.slice(0, 80), text: rest.join('\n').trim(), reward: String(Number(c.reward) / 1e18), tipsClose: c.tipsClose, decideBy: c.decideBy, company: c.company };
  } catch { /* Ask the second server. */ }
  throw new Error('no answer');
}
/** "down" is true when BNB Chain gave no answer, which is not the same as "no open cases". */
export async function listCases(on: Network): Promise<{ cases: ListedCase[]; down: boolean }> {
  const got = await Promise.allSettled(CASES[on.chain].map((id) => one(on, id)));
  return { cases: got.flatMap((g) => (g.status === 'fulfilled' && g.value ? [g.value] : [])), down: got.some((g) => g.status === 'rejected') };
}

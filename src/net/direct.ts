// Direct connections, for the two public pages that need them: the company desk, and the live checks on Trace. Never for a tipster:
// /tip and /claim can't import this file (a test checks), and their policy would refuse it anyway. See DIRECT in flows.ts for the reasons.
import { decodeFunctionResult, encodeFunctionData, hexToString, parseAbi, type Hex } from 'viem';
import { ask, read, refusal, TOKEN, type CaseFacts, type TipFacts } from '../abi.ts';
import { NEAR_ORIGIN, type Network } from '../settings.ts';

type Reply<T> = { result?: T; error?: { code?: number; message?: string; data?: unknown } };
export class NoAnswer extends Error {}
async function rpc<T>(on: Network, method: string, params: unknown[], server?: string): Promise<T> {
  let last = ''; for (const s of server ? [server] : on.servers) try {
    const r = await fetch(s, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }), signal: AbortSignal.timeout(12_000), credentials: 'omit', referrerPolicy: 'no-referrer' }), a = (await r.json()) as Reply<T>;
    if (a.error) { const data = typeof a.error.data === 'object' ? (a.error.data as { data?: unknown } | null)?.data : a.error.data, word = refusal(data); if (word) throw new Refused(word); last = a.error.message ?? 'refused'; continue; }
    return a.result as T;
  } catch (e) { if (e instanceof Refused) throw e; last = String((e as Error)?.message ?? e); }
  throw new NoAnswer(last.slice(0, 160));
}
/** The contract said no, in its own word. */
export class Refused extends Error {}
const view = (on: Network, to: Hex, data: Hex, from?: Hex) => rpc<Hex>(on, 'eth_call', [{ to, data, ...(from ? { from } : {}) }, 'latest']);

/** A free test call. Returns the contract's own word for its refusal, or "" when it would have gone through. */
export async function attempt(on: Network, from: Hex, data: Hex): Promise<string> { try { await view(on, on.contract, data, from); return ''; } catch (e) { if (e instanceof Refused) return e.message; throw e; } }

export type Whole = { id: number; facts: CaseFacts; title: string; text: string };
const HELPER = '0xcA11bde05977b3631167028862bE2a173976CA11', MANY = parseAbi(['struct Call { address target; bool allowFailure; bytes callData; }', 'struct Result { bool success; bytes returnData; }', 'function aggregate3(Call[] calls) payable returns (Result[] returnData)']);
async function many(on: Network, calls: Hex[]): Promise<Hex[]> { const data = encodeFunctionData({ abi: MANY, functionName: 'aggregate3', args: [calls.map((callData) => ({ target: on.contract, allowFailure: false, callData }))] }); return decodeFunctionResult({ abi: MANY, functionName: 'aggregate3', data: await view(on, HELPER, data) }).map((r) => r.returnData); }
const toCase = (id: number, data: Hex): Whole => { const [facts, brief] = read('getCase', data), [title, ...rest] = hexToString(brief).split('\n'); return { id, facts, title, text: rest.join('\n').trim() }; };
export const oneCase = async (on: Network, id: number) => toCase(id, await view(on, on.contract, ask('getCase', [id])));
/** Every case of one company, newest first. The contract keeps no list for each company, so this reads them all, 60 at a time. */
export async function casesOf(on: Network, company: Hex): Promise<Whole[]> {
  const count = read('caseCount', await view(on, on.contract, ask('caseCount', []))), pages: number[][] = []; for (let top = count; top > 0; top -= 60) pages.push(Array.from({ length: Math.min(60, top) }, (_, i) => top - i));
  const out: Whole[] = []; for (let i = 0; i < pages.length; i += 4) for (const page of await Promise.all(pages.slice(i, i + 4).map(async (ids) => (await many(on, ids.map((id) => ask('getCase', [id])))).map((d, n) => toCase(ids[n], d))))) out.push(...page.filter((c) => c.facts.company.toLowerCase() === company.toLowerCase()));
  return out;
}
export type SealedTip = { id: number; facts: TipFacts; envelope: Hex };
/** The contract hands out 20 tips in one call. */
export async function tipsOf(on: Network, caseId: number, count: number): Promise<SealedTip[]> {
  const pages = await Promise.all(Array.from({ length: Math.ceil(count / 20) }, async (_, p) => read('getTips', await view(on, on.contract, ask('getTips', [caseId, BigInt(p * 20), 20n])))));
  return pages.flatMap(([ids, tips, envelopes]) => ids.map((id, i) => ({ id, facts: tips[i], envelope: envelopes[i] })));
}
const amount = async (on: Network, functionName: 'balanceOf' | 'allowance', args: readonly Hex[]) => BigInt(await view(on, on.token, encodeFunctionData({ abi: TOKEN, functionName, args } as never)));
export const tokensOf = (on: Network, who: Hex) => amount(on, 'balanceOf', [who]);
export const allowanceOf = (on: Network, who: Hex) => amount(on, 'allowance', [who, on.contract]);
export const gasMoneyOf = async (on: Network, who: Hex) => BigInt(await rpc<Hex>(on, 'eth_getBalance', [who, 'latest']));
export async function landed(on: Network, hash: Hex): Promise<boolean | undefined> { for (let i = 0; i < 40; i++) { const r = await rpc<{ status: Hex } | null>(on, 'eth_getTransactionReceipt', [hash]).catch(() => null); if (r) return r.status === '0x1'; await new Promise((y) => setTimeout(y, 1500)); } return undefined; }
/** The exact data of an old transaction, so that it can be tried again. */
export const transactionInput = async (on: Network, hash: Hex): Promise<Hex> => { const t = await rpc<{ input: Hex } | null>(on, 'eth_getTransactionByHash', [hash]); if (!t) throw new NoAnswer('that transaction was not found'); return t.input; };

/** NEAR's public status page, without a key. "missing" is NEAR's own "not found". */
export async function nearKnows(depositAddress: string): Promise<{ found: 'found' | 'missing'; word: string }> {
  const r = await fetch(`${NEAR_ORIGIN}/v0/status?depositAddress=${depositAddress}`, { signal: AbortSignal.timeout(15_000), credentials: 'omit', referrerPolicy: 'no-referrer' }), j = (await r.json()) as { status?: string; message?: string };
  if (r.status === 200 && typeof j.status === 'string') return { found: 'found', word: j.status }; if (r.status === 404 && /not found/i.test(j.message ?? '')) return { found: 'missing', word: 'Not found' }; throw new NoAnswer(`NEAR answered ${r.status}`);
}

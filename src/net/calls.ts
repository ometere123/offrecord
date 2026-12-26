// The questions /tip and /claim ask, on top of the one doorway. Nothing here talks to the network by itself.
import { decodeFunctionResult, encodeFunctionData, keccak256, parseAbi, parseEventLogs, type Hex, type Log } from 'viem';
import type { PrivateKeyAccount } from 'viem/accounts';
import { ask, OFFRECORD, read, TOKEN, type CaseFacts, type Status } from '../abi';
import { requestText, type Action } from '../api';
import { API_ORIGIN, NEAR_ORIGIN, type Network } from '../settings';
import type { Flow } from './flows';
import { net, NoLine, Unsure } from './net';

export { NoLine, Unsure } from './net';
export const now = () => Math.floor(Date.now() / 1000);
const HELPER = '0xcA11bde05977b3631167028862bE2a173976CA11', CLOCK = parseAbi(['function getCurrentBlockTimestamp() view returns (uint256)']); // Multicall3, at the same address on both networks.
const OLD = 300; // Seconds. BNB Chain makes a block about every second.

type Answers = { data: Hex[]; at: number };
/** Asks one server, in one request, together with its network and its clock. An answer from another network or an old one is not used. */
async function askServer(flow: Flow, on: Network, server: string, calls: { to: Hex; data: Hex }[]): Promise<Answers> {
  const call = (c: { to: Hex; data: Hex }) => ({ method: 'eth_call', params: [c, 'latest'] as unknown[] });
  const batch = [{ method: 'eth_chainId', params: [] as unknown[] }, call({ to: HELPER, data: encodeFunctionData({ abi: CLOCK }) }), ...calls.map(call)].map((q, id) => ({ jsonrpc: '2.0', id, ...q }));
  const r = await net(flow, server, { method: 'POST', body: JSON.stringify(batch) }), list = JSON.parse(r.body) as { id: number; result?: Hex }[], got = batch.map((q) => list.find((a) => a.id === q.id)?.result);
  if (Number(got[0]) !== on.chain) throw new Error('another network answered');
  if (got.some((g) => typeof g !== 'string' || !/^0x[0-9a-f]+$/i.test(g))) throw new Error('the answer was incomplete');
  const at = Number(decodeFunctionResult({ abi: CLOCK, data: got[1]! })); if (Math.abs(now() - at) > OLD) throw new Error('the answer was old, or this device’s clock is wrong');
  return { data: got.slice(2) as Hex[], at };
}
const plain = (v: unknown) => JSON.stringify(v, (_, x) => (typeof x === 'bigint' ? String(x) : x));

/** "agree": both servers gave the same answer. "one": only one gave a usable answer. "split": they differ. "none": neither did. */
export type Seen<T> = { how: 'agree' | 'one'; value: T; at: number } | { how: 'split' | 'none'; why: string };
async function both<T>(flow: Flow, on: Network, calls: { to: Hex; data: Hex }[], decode: (data: Hex[]) => T): Promise<Seen<T>> {
  const got = await Promise.allSettled(on.servers.map(async (s) => { const a = await askServer(flow, on, s, calls); return { value: decode(a.data), at: a.at }; }));
  const gone = got.find((g) => g.status === 'rejected' && g.reason instanceof NoLine) as PromiseRejectedResult | undefined; if (gone) throw gone.reason;
  const ok = got.flatMap((g) => (g.status === 'fulfilled' ? [g.value] : [])), why = got.flatMap((g) => (g.status === 'rejected' ? [String((g.reason as Error)?.message ?? g.reason).slice(0, 120)] : [])).join('; ');
  if (!ok.length) return { how: 'none', why }; if (ok.length === 1) return { how: 'one', ...ok[0] };
  return plain(ok[0].value) === plain(ok[1].value) ? { how: 'agree', value: ok[0].value, at: Math.min(ok[0].at, ok[1].at) } : { how: 'split', why: 'the two servers disagree' };
}
/** The part of a case that a tip depends on. The tip count is left out, because it changes while people write. */
export type CaseKey = Pick<CaseFacts, 'company' | 'reward' | 'tipsClose' | 'decideBy' | 'state' | 'inboxKey'>;
export const readCase = (on: Network, caseId: number) => both<CaseKey>('readCase', on, [{ to: on.contract, data: ask('getCase', [caseId]) }], ([d]) => { const [c] = read('getCase', d); return { company: c.company, reward: c.reward, tipsClose: c.tipsClose, decideBy: c.decideBy, state: c.state, inboxKey: c.inboxKey }; });
export type CodeStatus = { tipId: number; caseId: number; lockHash: Hex; state: number; approvedTip: number; company: Hex; reward: bigint; decideBy: number; claimBy: number; back: bigint };
/** Everything a returning tipster needs, from the claim key alone. "back" is USDT held by the claim key, which only happens after a refund. */
export const readCode = (on: Network, claimKey: Hex) => both<CodeStatus>('checkCode', on, [{ to: on.contract, data: ask('statusOf', [claimKey]) }, { to: on.token, data: encodeFunctionData({ abi: TOKEN, functionName: 'balanceOf', args: [claimKey] }) }], ([d, b]) => {
  const [tipId, t, c]: Status = read('statusOf', d); return { tipId, caseId: t.caseId, lockHash: t.lockHash, state: c.state, approvedTip: c.approvedTip, company: c.company, reward: c.reward, decideBy: c.decideBy, claimBy: c.claimBy, back: BigInt(b) };
});

/** One plain question to a BNB Chain server. Tries the second when the first does not answer, or has not seen it yet. */
async function rpc<T>(flow: Flow, on: Network, method: string, params: unknown[], seen: (v: T) => boolean = () => true): Promise<T> {
  let last: unknown, unseen: { v: T } | undefined;
  for (const server of on.servers) try { const r = await net(flow, server, { method: 'POST', body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) }), a = JSON.parse(r.body) as { result?: T; error?: { message?: string } }; if (a.error) throw new Error(a.error.message ?? 'refused'); if (seen(a.result as T)) return a.result as T; unseen = { v: a.result as T }; } catch (e) { if (e instanceof NoLine) throw e; last = e; }
  if (unseen) return unseen.v; throw last;
}
/** Looks for the contract's own RewardPaid event in that transaction. True only when case, tip, amount and address all match. Undefined means "not seen yet". */
export async function released(on: Network, transaction: string, want: { caseId: number; tipId: number; reward: bigint; payTo?: string }): Promise<{ payTo: Hex } | false | undefined> {
  if (!/^0x[0-9a-fA-F]{64}$/.test(transaction)) return undefined;
  const r = await rpc<{ status: Hex; logs: Log[] } | null>('checkCode', on, 'eth_getTransactionReceipt', [transaction], (v) => !!v); if (!r) return undefined; if (r.status !== '0x1') return false;
  const e = parseEventLogs({ abi: OFFRECORD, eventName: 'RewardPaid', logs: r.logs.filter((l) => l.address.toLowerCase() === on.contract.toLowerCase()) }).find((x) => x.args.caseId === want.caseId && x.args.tipId === want.tipId && x.args.reward === want.reward);
  return e && (!want.payTo || e.args.payTo.toLowerCase() === want.payTo.toLowerCase()) ? { payTo: e.args.payTo } : false;
}

/** Our API. Its answer is a status and a small object. */
export async function api(flow: Flow, path: string, on: Network, body: object): Promise<{ status: number; json: any }> { const r = await net(flow, `${API_ORIGIN}/v1/${path}`, { method: 'POST', body: JSON.stringify({ chain: on.chain, ...body }) }); let json: unknown = {}; try { json = JSON.parse(r.body); } catch { /* Not our API's words. The status says enough. */ } return { status: r.status, json }; }
/** The claim key signs six lines, so nobody else can ask about this tip. */
export const signed = async (key: PrivateKeyAccount, action: Action, on: Network, tipId: number, zec = '') => { const time = now(); return { tipId, time, ...(zec ? { zec } : {}), signature: await key.signMessage({ message: requestText(action, on.chain, tipId, zec, time) }) }; };

/** Asks NEAR's public page, without any key, about this quote and about an ordinary one. */
export async function privateRoute(mine: string, ordinary: string): Promise<'private' | 'public' | 'unclear'> {
  const look = async (address: string) => { try { const r = await net('privateRoute', `${NEAR_ORIGIN}/v0/status?depositAddress=${address}`), j = JSON.parse(r.body) as { status?: string; statusCode?: number; message?: string }; return r.status === 200 && typeof j.status === 'string' ? 'found' : r.status === 404 && /not found/i.test(j.message ?? '') ? 'missing' : 'unclear'; } catch (e) { if (e instanceof NoLine) throw e; return 'unclear'; } };
  const [a, b] = await Promise.all([look(mine), /^0x[0-9a-fA-F]{40}$/.test(ordinary) ? look(ordinary) : 'unclear']);
  return a === 'found' ? 'public' : a === 'missing' && b === 'found' ? 'private' : 'unclear'; // If the ordinary one is not found either, the page may simply not be working.
}

/** After a refund, the claim key itself sends the USDT to the new quote. It signs here, and a BNB Chain server passes it on.
 *  Sending the same signed bytes to the second server is safe: they carry one number, so they can only count once. */
export async function sendRefund(on: Network, key: PrivateKeyAccount, payTo: Hex, amount: bigint): Promise<Hex> {
  const [nonce, gasPrice] = await Promise.all([rpc<Hex>('checkCode', on, 'eth_getTransactionCount', [key.address, 'latest']), priceOf(on)]);
  const raw = await key.signTransaction({ type: 'legacy', chainId: on.chain, nonce: Number(nonce), gasPrice, gas: TRANSFER, to: on.token, data: encodeFunctionData({ abi: TOKEN, functionName: 'transfer', args: [payTo, amount] }) });
  try { await rpc<Hex>('retry', on, 'eth_sendRawTransaction', [raw]); } catch (e) { if (!(e instanceof Unsure) && !/already known|known transaction/i.test(String(e))) throw e; } // The caller watches the balance to see that it left.
  return keccak256(raw);
}
const TRANSFER = 65_000n, priceOf = async (on: Network) => (BigInt(await rpc<Hex>('checkCode', on, 'eth_gasPrice', [])) * 5n) / 4n;
/** Can this address not yet pay for one transfer? */
export const needsGas = async (on: Network, address: Hex) => { const [has, price] = await Promise.all([rpc<Hex>('checkCode', on, 'eth_getBalance', [address, 'latest']), priceOf(on)]); return BigInt(has) < price * TRANSFER; };

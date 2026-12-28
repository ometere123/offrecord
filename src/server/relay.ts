// Sends transactions for one chain, one at a time and in order. Everything the API does happens here.
// It never sees an internet address or a header: worker.ts passes on only the body. It writes no logs.
// It keeps: the next transaction number, used stamps, daily totals, the last block searched for payouts, and the public address and transaction of each payout. After a refund, also NEAR's address for the last new quote, and how often that tip got gas.
// For one hour it also keeps when each tip asked for a quote, and the one-time address NEAR gave for it. It never keeps a ZEC address.
import { encodeEventTopics, encodeFunctionData, keccak256, parseEventLogs, recoverMessageAddress, toHex as hexOf, type Hex, type Log } from 'viem';
import { privateKeyToAccount, type PrivateKeyAccount } from 'viem/accounts';
import { ask, OFFRECORD, read, State, TOKEN, type Status } from '../abi.ts';
import { practiceSeal, requestText, type Action } from '../api.ts';
import { fromHex } from '../core/bytes.ts';
import { SIZE } from '../core/envelope.ts';
import { refundOf } from '../core/quote.ts';
import { stampOk } from '../core/stamp.ts';
import { checkZcashAddress } from '../core/zaddr.ts';
import { COMPARE_ZEC, mayPay, NETWORKS, ready, type Network } from '../settings.ts';
import { Chain, Refused } from './chain.ts';
import { deposited, ordinary, quote, status, type NearSetup } from './oneclick.ts';
import { openCase, readTip } from './practice.ts';

export type Env = { RELAY_KEY_TESTNET?: string; RELAY_KEY_BSC?: string; PRACTICE_COMPANY_KEY?: string; ONECLICK_API_KEY?: string; PRIVATE_ROUTE?: string };
export interface Store { get<T>(key: string): Promise<T | undefined>; put(key: string, value: unknown): Promise<void>; delete(key: string): Promise<unknown>; list<T>(o: { prefix: string; limit?: number }): Promise<Map<string, T>>; setAlarm(at: number): Promise<void>; getAlarm(): Promise<number | null> }
export type Answer = { status: number; body: unknown };
type Body = Record<string, unknown>;
type Quoted = { at: number; payTo: string };
/** sure: its receipt showed the contract's own RewardPaid event for this tip. Until then it is only a transaction that we sent. */
type Payout = { payTo: Hex; transaction: Hex; at?: number; sure?: true };
type Searched = { block: number; at: number };

/** A plain refusal for the visitor. "nothing_here" covers both "no such tip" and "wrong signature", on purpose. */
class No extends Error { code: string; status: number; constructor(code: string, status = 400) { super(code); this.code = code; this.status = status; } }
const nothingHere = () => new No('nothing_here', 404);
const TIPS_A_DAY = { 56: 50, 97: 300 } as const, PRACTICE_A_DAY = 200, QUOTES_AN_HOUR = 5, FLOOR = 100_000_000n; // 0.1 gwei
/** In blocks. On 26 December 2026 the one public server that searches events went back 10,078 of them, and took at most 10,000 at once. The overlap covers servers that are a little behind each other. */
const REACH = 9_500, STEP = 5_000, OVERLAP = 400, EVERY = 300; // Seconds between two searches.
const wait = (ms: number) => new Promise<void>((yes) => setTimeout(yes, ms));
const isHex = (v: unknown, bytes: number): v is Hex => typeof v === 'string' && new RegExp(`^0x[0-9a-fA-F]{${bytes * 2}}$`).test(v);
const isCount = (v: unknown): v is number => Number.isInteger(v) && (v as number) > 0 && (v as number) < 2 ** 32;

export class Relay {
  readonly net: Network; readonly chain: Chain; readonly store: Store; readonly env: Env; readonly call: typeof fetch; readonly keepAlive: (p: Promise<unknown>) => void;
  #line: Promise<unknown> = Promise.resolve(); #busy = new Map<string, Promise<Answer>>(); #stamping = new Set<string>();
  constructor(store: Store, env: Env, chain: 56 | 97, call: typeof fetch, keepAlive: (p: Promise<unknown>) => void = () => {}) { this.store = store; this.env = env; this.net = NETWORKS[chain]; this.call = call; this.keepAlive = keepAlive; this.chain = new Chain(this.net, call); }

  get #near(): NearSetup { return { key: this.env.ONECLICK_API_KEY, privateRoute: this.env.PRIVATE_ROUTE !== 'off' && !!this.env.ONECLICK_API_KEY, call: this.call }; }
  #wallet(who: 'relay' | 'company'): PrivateKeyAccount { const key = who === 'company' ? this.net.chain === 97 && this.env.PRACTICE_COMPANY_KEY : this.net.chain === 97 ? this.env.RELAY_KEY_TESTNET : this.env.RELAY_KEY_BSC; if (!key) throw new No('resting', 503); return privateKeyToAccount(key as Hex); }
  #now() { return Math.floor(Date.now() / 1000); }

  async run(path: string, body: Body): Promise<Answer> {
    const work = { health: () => this.health(), tip: () => this.tip(body), quote: () => this.quote(body), claim: () => this.claim(body), payout: () => this.payout(body), gas: () => this.gas(body), practice: () => this.practice(body) }[path];
    if (!work) return { status: 404, body: { error: 'nothing_here' } };
    if (ready(this.net)) await this.#wake(EVERY * 1000).catch(() => {}); // If the alarm ever stopped, the next request starts it again.
    try { return { status: 200, body: await work() }; }
    catch (e) {
      if (e instanceof No) return { status: e.status, body: { error: e.code } };
      if (e instanceof Refused) return { status: 409, body: { error: 'contract', word: e.word } };
      return { status: 502, body: { error: 'unavailable' } };
    }
  }

  // ---------- sending ----------
  /** One at a time, so no two transactions share a number. */
  #inOrder<T>(work: () => Promise<T>): Promise<T> { const p = this.#line.then(work, work); this.#line = p.catch(() => {}); return p; }
  async #send(who: 'relay' | 'company', tx: { to: Hex; data?: Hex; value?: bigint }, rehearsed: () => Promise<void> = async () => {}): Promise<Hex> {
    const account = this.#wallet(who), key = `next:${account.address}`;
    // Asking for the gas also rehearses the transaction. If the contract would refuse, nothing is sent.
    const gas = BigInt(await this.chain.rpc<Hex>('eth_estimateGas', [{ from: account.address, to: tx.to, data: tx.data ?? '0x', value: hexOf(tx.value ?? 0n) }]));
    await rehearsed();
    return this.#inOrder(async () => {
      // Public servers refuse now and then when many tips arrive at once. A refusal is tried again, after a look whether the transaction got through anyway.
      for (let i = 0; ; i++) {
        try {
          const [onChain, price, saved] = await Promise.all([this.chain.rpc<Hex>('eth_getTransactionCount', [account.address, 'pending']), this.#price(), this.store.get<{ next: number; at: number }>(key)]);
          // Servers can lag by a few blocks, so our own count wins while it is fresh. After a quiet minute the chain is right.
          const nonce = Math.max(Number(onChain), saved && this.#now() - saved.at < 60 ? saved.next : 0);
          const raw = await account.signTransaction({ type: 'legacy', chainId: this.net.chain, nonce, gasPrice: price, gas: gas + gas / 5n, to: tx.to, data: tx.data ?? '0x', value: tx.value ?? 0n }), hash = keccak256(raw);
          const sent = (await Promise.allSettled(this.net.servers.map((server) => this.#handOver(server, raw)))).some((a) => a.status === 'fulfilled') || !!(await this.chain.firstReal('eth_getTransactionByHash', [hash]));
          if (sent) { await this.store.put(key, { next: nonce + 1, at: this.#now() }); return hash; }
        } catch { /* A server had no answer. */ }
        if (i >= 4) throw new Error('not sent'); await wait(400 * (i + 1));
      }
    });
  }
  async #handOver(server: string, raw: Hex) { const r = await this.call(server, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'eth_sendRawTransaction', params: [raw] }), signal: AbortSignal.timeout(8000) }); const a = (await r.json()) as { result?: string; error?: { message?: string } }; if (!a.result && !/already known|known transaction/i.test(a.error?.message ?? '')) throw new Error(a.error?.message ?? 'refused'); }
  async #price() { const p = BigInt(await this.chain.rpc<Hex>('eth_gasPrice', [])); return p > FLOOR ? p : FLOOR; }
  /** Asks both servers, because one can be a few blocks behind. Undefined means that neither has seen it yet. */
  async #receipt(hash: Hex) { const r = await this.chain.firstReal<{ status: Hex; logs: Log[] }>('eth_getTransactionReceipt', [hash]); return r && { ok: r.status === '0x1', logs: r.logs }; }
  /** Waits up to about 25 seconds. Undefined means "sent, but not seen yet", which is not the same as failed. */
  async #landed(hash: Hex): Promise<{ ok: boolean; logs: Log[] } | undefined> {
    for (let i = 0; i < 22; i++) { await wait(i ? 1100 : 600); const r = await this.#receipt(hash); if (r) return r; }
    return undefined;
  }
  /** Two copies of the same request at the same moment share one answer. A double click sends once. */
  async #once(key: string, work: () => Promise<unknown>): Promise<unknown> {
    const going = this.#busy.get(key); if (going) return (await going).body;
    const p = work().then((body) => ({ status: 200, body })); this.#busy.set(key, p);
    try { return (await p).body; } finally { this.#busy.delete(key); }
  }
  async #spend(what: 'tips' | 'practice', limit: number) { const key = `day:${new Date().toISOString().slice(0, 10)}:${what}`, n = (await this.store.get<number>(key)) ?? 0; if (n >= limit) throw new No('resting', 429); await this.store.put(key, n + 1); }
  async #left(what: 'tips' | 'practice', limit: number) { return Math.max(0, limit - ((await this.store.get<number>(`day:${new Date().toISOString().slice(0, 10)}:${what}`)) ?? 0)); }
  async #useStamp(id: string) { const key = `stamp:${id}`; if (this.#stamping.has(key)) throw new No('stamp_used', 409); this.#stamping.add(key); try { if (await this.store.get(key)) throw new No('stamp_used', 409); await this.store.put(key, this.#now()); } finally { this.#stamping.delete(key); } }

  // ---------- who is asking ----------
  /** The claim key signs six lines. Its tip is looked up from the signature itself, so a wrong signature and an unknown tip look the same. */
  async #who(action: Action, body: Body, zec = ''): Promise<{ key: Hex; status: Status }> {
    const { tipId, time, signature } = body; if (!isCount(tipId) || !Number.isInteger(time) || !isHex(signature, 65) || Math.abs(this.#now() - (time as number)) > 300) throw nothingHere();
    let key: Hex; try { key = await recoverMessageAddress({ message: requestText(action, this.net.chain, tipId, zec, time as number), signature }); } catch { throw nothingHere(); }
    const s = read('statusOf', await this.chain.view(this.net.contract, ask('statusOf', [key]))); if (s[0] !== tipId) throw nothingHere();
    return { key, status: s };
  }

  // ---------- the seven endpoints ----------
  async health() {
    if (!ready(this.net)) return { ok: false, service: 'offrecord-api', chain: this.net.chain, relay: (await this.#facts()).relay }; // No contract on this chain yet.
    const near = this.#near;
    return { ok: true, service: 'offrecord-api', chain: this.net.chain, contract: this.net.contract, tipsLeft: await this.#left('tips', TIPS_A_DAY[this.net.chain]), ...(this.net.chain === 97 ? { practiceLeft: await this.#left('practice', PRACTICE_A_DAY) } : {}), privateRoute: near.privateRoute, ...(await this.#facts()) };
  }
  /** Public anyway: the wallet that pays the gas, and when we last searched for payouts. */
  async #facts() { const s = await this.store.get<Searched>('searched'); let relay: Hex | undefined; try { relay = this.#wallet('relay').address; } catch { /* No key yet. */ } return { relay, searched: s?.at ?? 0 }; }

  async tip(b: Body) {
    const { caseId, claimKey, lockHash, envelope, stamp } = b;
    if (!isCount(caseId) || !isHex(claimKey, 20) || !isHex(lockHash, 32) || !isHex(envelope, SIZE)) throw new No('bad_tip');
    if (!stampOk(caseId, claimKey, fromHex(envelope), stamp as number)) throw new No('bad_stamp');
    const id = keccak256(`${claimKey}${envelope.slice(2)}${(stamp as number).toString(16).padStart(8, '0')}` as Hex).slice(2, 34);
    await this.#useStamp(id); let transaction: Hex;
    const data = encodeFunctionData({ abi: OFFRECORD, functionName: 'postTip', args: [caseId, claimKey, lockHash, envelope] });
    try { transaction = await this.#send('relay', { to: this.net.contract, data }, () => this.#spend('tips', TIPS_A_DAY[this.net.chain])); } catch (e) { await this.store.delete(`stamp:${id}`); throw e; } // Nothing was sent, so the stamp is still good.
    const r = await this.#landed(transaction); if (!r) return { transaction, landed: false }; if (!r.ok) throw new Refused('BadClaimKey');
    const posted = parseEventLogs({ abi: OFFRECORD, eventName: 'TipPosted', logs: r.logs })[0], tipId = Number(posted.args.tipId);
    if (this.net.chain === 97 && this.env.PRACTICE_COMPANY_KEY) await this.#queueReading(caseId, tipId);
    return { transaction, landed: true, tipId };
  }

  async quote(b: Body) {
    const zec = checkZcashAddress(String(b.zec ?? '')); if (!zec.ok || !mayPay(this.net, zec.address)) throw new No('bad_address');
    const { key, status: [tipId, , c] } = await this.#who('quote', b, zec.address), paid = await this.store.get<Payout>(`payout:${tipId}`);
    // A second quote after the claim is only for a swap that NEAR refunded.
    const retry = c.state === State.Paid && c.approvedTip === tipId && !!paid && this.net.near && (await status(this.#near, paid.payTo)).word === 'REFUNDED';
    if (!retry && (c.state !== State.Approved || c.approvedTip !== tipId)) throw nothingHere();
    const now = this.#now(), slot = `quotes:${tipId}`, asked = ((await this.store.get<Quoted[]>(slot)) ?? []).filter((q) => now - q.at < 3600); if (asked.length >= QUOTES_AN_HOUR) throw new No('too_many_quotes', 429);
    const remember = (payTo: string) => this.store.put(slot, [...asked, { at: now, payTo: payTo.toLowerCase() }]); await remember(''); await this.#wake(3_600_000);
    if (!this.net.near) { const payTo = hexOf(crypto.getRandomValues(new Uint8Array(20))); await remember(payTo); return { simulated: true, payTo }; } // Testnet. Nobody holds a key to this address.
    // The first quote is for the whole reward. After a refund, it is for exactly what is there, as we read it ourselves.
    const amount = retry ? await this.#refund(key, c.reward) : c.reward; if (!amount) throw new No('not_refunded', 409);
    const near = this.#near, a = { reward: amount, recipient: zec.address, refundTo: key, company: c.company, now };
    // The second quote is only for the comparison. It would pay an address that nobody owns, so its deposit address is never remembered, and claim() refuses it.
    const [answer, compare] = await Promise.all([quote(near, a), near.privateRoute ? ordinary(near, a, COMPARE_ZEC).catch(() => '') : '']).catch(() => { throw new No('near_unavailable', 502); }), payTo = (answer as { quote: { depositAddress: Hex } }).quote.depositAddress;
    await remember(payTo); if (retry) await this.store.put(`retry:${tipId}`, payTo);
    return { route: near.privateRoute ? 'private' : 'public', quote: answer, ordinary: compare };
  }

  /** The refund at the code's own address, read from both BNB Chain servers. The lower answer counts, and 0 means that it is not there. */
  async #refund(key: Hex, reward: bigint): Promise<bigint> {
    const data = encodeFunctionData({ abi: TOKEN, functionName: 'balanceOf', args: [key] }), [a, b] = await Promise.all(this.net.servers.map(async (s) => BigInt(await this.chain.rpc<Hex>('eth_call', [{ to: this.net.token, data }, 'latest'], [s])))) as [bigint, bigint];
    return refundOf(a < b ? a : b, reward);
  }

  async claim(b: Body) {
    const { tipId, payTo, validUntil, lockKey, signature } = b;
    if (!isCount(tipId) || !isHex(payTo, 20) || !Number.isInteger(validUntil) || !isHex(lockKey, 32) || !isHex(signature, 65)) throw new No('bad_claim');
    return this.#once(`claim:${tipId}`, async () => {
      // Sent before? Then that is the answer, unless it failed or was lost. The contract pays each tip once, so sending again after that is safe.
      const before = await this.store.get<Payout>(`payout:${tipId}`), seen = before && (await this.#receipt(before.transaction));
      if (before && (seen?.ok || (!seen && this.#now() - (before.at ?? 0) < 120))) return { transaction: before.transaction, landed: !!seen, payTo: before.payTo };
      // Real money goes only to an address that NEAR gave us for this tip in the last hour, and quote() never asks for one that pays an address nobody owns.
      if (this.net.near && !((await this.store.get<Quoted[]>(`quotes:${tipId}`)) ?? []).some((q) => q.payTo === payTo.toLowerCase() && this.#now() - q.at < 3600)) throw new No('not_our_quote', 409);
      let transaction: Hex;
      try { transaction = await this.#send('relay', { to: this.net.contract, data: encodeFunctionData({ abi: OFFRECORD, functionName: 'claim', args: [tipId, payTo, validUntil as number, lockKey, signature] }) }); }
      catch (e) { const found = e instanceof Refused && e.word === 'NotApproved' ? await this.#paidByAnother(tipId) : undefined; if (!found) throw e; return { transaction: found.transaction, payTo: found.payTo, landed: true }; }
      // Written before the receipt, because the page needs to find this transaction again after a reload. The page checks it on BNB Chain itself.
      await this.store.put(`payout:${tipId}`, { payTo, transaction, at: this.#now() } satisfies Payout);
      const r = await this.#landed(transaction); if (r && !r.ok) { const found = await this.#paidByAnother(tipId); if (!found) throw new Refused('NotApproved'); return { transaction: found.transaction, payTo: found.payTo, landed: true }; }
      if (this.net.near) this.keepAlive(deposited(this.#near, payTo, transaction));
      return { transaction, landed: !!r, payTo };
    });
  }
  // ---------- payouts that did not come from us ----------
  /** Anyone may send a signed claim to the contract, so a reward can be paid without our API, or by someone's copy of a claim that we sent too.
   *  Nobody can look that up hours later: of our two public servers, one refuses every event search and the other goes back only about 75 minutes on mainnet. So alarm() runs this every five minutes, and each payout is noted while it can still be found.
   *  A search only names a transaction. It counts once its receipt shows the contract's own RewardPaid event. */
  watch() { return this.#once('watch', () => this.#search()); }
  async #search(): Promise<void> {
    const before = await this.store.get<Searched>('searched'); let last: unknown;
    for (const whole of [true, false]) for (const server of this.net.servers) try { // First everything since the last search. If that is too old for both servers, then at least all they still have.
      const head = Number(await this.chain.rpc<Hex>('eth_blockNumber', [], [server])), start = (before?.block ?? head - REACH) - OVERLAP; let from = Math.max(0, whole ? start : Math.max(start, head - REACH)), hold = Infinity; if (from > head) throw new Error('that server is far behind');
      for (let i = 0; i < 40 && from <= head; i++) {
        const to = Math.min(from + STEP - 1, head), logs = await this.chain.rpc<Log[]>('eth_getLogs', [{ address: this.net.contract, fromBlock: hexOf(from), toBlock: hexOf(to), topics: encodeEventTopics({ abi: OFFRECORD, eventName: 'RewardPaid' }) }], [server]); if (!Array.isArray(logs)) throw new Error('no list');
        for (const e of parseEventLogs({ abi: OFFRECORD, eventName: 'RewardPaid', logs })) if (!(await this.#note(Number(e.args.tipId), e.transactionHash!))) hold = Math.min(hold, Number(e.blockNumber)); // Not confirmed yet, so the next search starts here again.
        await this.store.put('searched', { block: Math.min(to, hold), at: this.#now() } satisfies Searched); from = to + 1;
      }
      return;
    } catch (e) { last = e; }
    throw last;
  }
  /** Saves a payout, but only from the contract's own event in the receipt. */
  async #note(tipId: number, transaction: Hex): Promise<boolean> {
    const slot = `payout:${tipId}`, known = await this.store.get<Payout>(slot); if (known?.sure && known.transaction === transaction) return true;
    const payTo = await this.#paidIn(transaction, tipId); if (payTo) await this.store.put(slot, { payTo, transaction, at: this.#now(), sure: true } satisfies Payout); return !!payTo;
  }
  /** Where this transaction paid this tip's reward. False when it did not, undefined when no server has its receipt. */
  async #paidIn(transaction: Hex, tipId: number): Promise<Hex | false | undefined> {
    const r = await this.#receipt(transaction); if (!r) return undefined; if (!r.ok) return false;
    return parseEventLogs({ abi: OFFRECORD, eventName: 'RewardPaid', logs: r.logs.filter((l) => l.address.toLowerCase() === this.net.contract.toLowerCase()) }).find((e) => e.args.tipId === tipId)?.args.payTo ?? false;
  }
  async #paidByAnother(tipId: number): Promise<Payout | undefined> { await this.watch().catch(() => {}); const p = await this.store.get<Payout>(`payout:${tipId}`); return p?.sure ? p : undefined; }

  async payout(b: Body) {
    const { status: [tipId, , c] } = await this.#who('payout', b); let paid = await this.store.get<Payout>(`payout:${tipId}`);
    // The contract says it is paid. If our own transaction's receipt doesn't show that, someone else's copy came first.
    if (c.state === State.Paid && c.approvedTip === tipId && !paid?.sure) { const ours = paid && (await this.#paidIn(paid.transaction, tipId)); if (paid && ours) await this.store.put(`payout:${tipId}`, (paid = { ...paid, payTo: ours, sure: true })); else paid = (await this.#paidByAnother(tipId)) ?? (ours === false ? undefined : paid); }
    if (!paid) return { transaction: '', status: 'CHECKING', zec: '', zcash: '' }; // No answer yet. That is neither paid nor failed, and the page says "Still checking".
    if (!this.net.near) return { transaction: paid.transaction, payTo: paid.payTo, status: 'SIMULATED', zec: '', zcash: '' };
    const again = await this.store.get<Hex>(`retry:${tipId}`), first = await status(this.#near, paid.payTo).catch(() => ({ word: 'UNKNOWN', zec: '', zcash: '' }));
    const second = again ? await status(this.#near, again).catch(() => ({ word: 'UNKNOWN', zec: '', zcash: '' })) : undefined;
    const now = second && second.word !== 'PENDING_DEPOSIT' ? second : first; // A retry quote that was never paid does not count yet. The page checks the balance itself.
    return { transaction: paid.transaction, payTo: paid.payTo, status: now.word, zec: now.zec, zcash: now.zcash, ...(again ? { retried: again, retryStatus: second?.word } : {}) };
  }

  async gas(b: Body) {
    const { key, status: [tipId, , c] } = await this.#who('gas', b), paid = await this.store.get<Payout>(`payout:${tipId}`);
    if (c.state !== State.Paid || c.approvedTip !== tipId || !paid || !this.net.near || (await status(this.#near, paid.payTo)).word !== 'REFUNDED' || !(await this.#refund(key, c.reward))) throw new No('not_refunded', 409);
    return this.#once(`gas:${tipId}`, async () => {
      // Enough for about two transfers. A tip gets it again only when it can't pay for one more, because a swap can be refunded twice, and five times at most.
      const slot = `gas:${tipId}`, given = (await this.store.get<number>(slot)) ?? 0, price = await this.#price(), has = BigInt(await this.chain.rpc<Hex>('eth_getBalance', [key, 'latest']));
      if (given >= 5 || has >= (price * 65_000n * 5n) / 4n) throw new No('already_used', 409);
      await this.store.put(slot, given + 1);
      try { const transaction = await this.#send('relay', { to: key, value: price * 65_000n * 3n }); await this.#landed(transaction); return { transaction }; } catch (e) { await this.store.put(slot, given); throw e; }
    });
  }

  // ---------- practice, testnet only ----------
  async practice(b: Body) {
    if (this.net.chain !== 97) throw nothingHere(); const company = this.#wallet('company');
    // With a signature: what the practice company read in this tip.
    if (b.tipId !== undefined) { const { status: [tipId, t, c] } = await this.#who('practice', b); if (c.company.toLowerCase() !== company.address.toLowerCase()) throw nothingHere(); return { read: (await readTip(this.chain, company, t.caseId, tipId)) ?? null }; }
    // With a stamp: a fresh practice case.
    const { name, time, stamp } = b; if (!isHex(name, 20) || !Number.isInteger(time) || Math.abs(this.#now() - (time as number)) > 300 || !stampOk(0, name, practiceSeal(time as number), stamp as number)) throw new No('bad_stamp');
    await this.#useStamp(`${name.slice(2)}${time}`); await this.#spend('practice', PRACTICE_A_DAY);
    let last: Hex = '0x'; for (const tx of await openCase(this.chain, company, this.#now())) last = await this.#sendAfter(tx, last);
    const r = await this.#landed(last), opened = r?.ok ? parseEventLogs({ abi: OFFRECORD, eventName: 'CaseOpened', logs: r.logs })[0] : undefined; if (!opened) throw new Error('practice case');
    return { caseId: Number(opened.args.caseId), transaction: last };
  }
  /** Money first: the case can only be rehearsed once the company really holds the practice USDT. */
  async #sendAfter(tx: { to: Hex; data: Hex }, before: Hex) { if (before !== '0x') await this.#landed(before); return this.#send('company', tx); }
  async #queueReading(caseId: number, tipId: number) { await this.store.put(`read:${tipId}`, caseId); await this.#wake(2000); }
  /** Makes sure that alarm() runs within this time. */
  async #wake(ms: number) { const at = await this.store.getAlarm(); if (!at || at > Date.now() + ms + 1000) await this.store.setAlarm(Date.now() + ms); }
  /** Runs every five minutes to look for payouts, and about two seconds after a tip lands. The practice company opens each new tip in its own cases and approves the first one it can read. */
  async alarm() {
    await this.#wake(EVERY * 1000); // First, so that it always runs again, whatever happens below.
    if (this.#now() - ((await this.store.get<Searched>('searched'))?.at ?? 0) >= EVERY - 30) await this.watch().catch(() => {}); // The next alarm starts where this one stopped.
    const waiting = await this.store.list<number>({ prefix: 'read:', limit: 10 }); let again = false;
    for (const [key, caseId] of waiting) {
      const tipId = Number(key.slice(5));
      try {
        const company = this.#wallet('company');
        const [c] = read('getCase', await this.chain.view(this.net.contract, ask('getCase', [caseId])));
        if (c.company.toLowerCase() === company.address.toLowerCase() && c.state === State.Open && (await readTip(this.chain, company, caseId, tipId))) await this.#landed(await this.#send('company', { to: this.net.contract, data: encodeFunctionData({ abi: OFFRECORD, functionName: 'approve', args: [tipId] }) }));
        await this.store.delete(key);
      } catch (e) { if (e instanceof Refused) await this.store.delete(key); else again = true; }
    }
    if (again || (await this.store.list({ prefix: 'read:', limit: 1 })).size) await this.store.setAlarm(Date.now() + 3000);
    const old = this.#now() - 2 * 86_400; for (const [key, at] of await this.store.list<number>({ prefix: 'stamp:', limit: 200 })) if (at < old) await this.store.delete(key); // The contract itself refuses a used claim key, so old stamps can go.
    const quotes = await this.store.list<Quoted[]>({ prefix: 'quotes:', limit: 200 }); for (const [key, l] of quotes) if (l.every((q) => !(this.#now() - q.at < 3600))) await this.store.delete(key); else await this.#wake(600_000);
  }
}

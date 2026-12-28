// Runs R1 to R3 with our own money. Without a step it only looks: it reads balances and the gas price, and sends nothing.
//
//   npm run real                                              The plan, the cost and what is missing. Read only.
//   YES="deploy" npm run real -- deploy                       Puts the contract on BNB Chain, only if it is exactly the one on the test network. Costs gas only. Then verifies it on Sourcify.
//   npm run real -- verify                                    Only the Sourcify part again. Sends no transaction.
//   YES="R1 5 USDT" npm run real -- R1 <case> <demo wallet>   Case 1. Posts a tip, waits for the owner's approval on /desk, and pays a plain wallet, the ordinary way.
//   npm run real -- R2 <case>                                 Case 2. Only watches: the owner tips, approves and claims on the live site. Saves the evidence.
//   npm run real -- R3-quote <case>                           Case 3. Asks NEAR for the 6 USDT quote, and makes the small file that the owner runs. Sends nothing.
//   YES="R3 5 USDT" npm run real -- R3 <signed line's file>   Sends that claim, sees that our API saved it, and watches NEAR until the refund is back.
//
// RUN=testnet rehearses the same steps on the test network. Without the exact words in YES, a step stops before its first transaction.
// The owner opens and approves every case on /desk, with their own wallet. This script holds only a small gas wallet: RUN_KEY_BSC, or on testnet TEST_STRANGER_KEY, in the ignored .env file.
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { x25519 } from '@noble/curves/ed25519.js';
import { encodeAbiParameters, encodeEventTopics, encodeFunctionData, formatEther, formatGwei, getContractAddress, keccak256, parseEther, parseEventLogs, recoverTypedDataAddress, toHex as hexOf, type Hex, type Log } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { ask, OFFRECORD, read, State, TOKEN, type CaseFacts } from '../src/abi.ts';
import { fromHex, toHex } from '../src/core/bytes.ts';
import { claimTypedData } from '../src/core/claim.ts';
import { keysFrom, newCode, readCode } from '../src/core/code.ts';
import { seal } from '../src/core/envelope.ts';
import { checkQuote } from '../src/core/quote.ts';
import { checkZcashAddress } from '../src/core/zaddr.ts';
import { Chain } from '../src/server/chain.ts';
import { quote, status } from '../src/server/oneclick.ts';
import { API_ORIGIN, mayPay, NETWORKS, ready, type Network } from '../src/settings.ts';
import { refundWords, usdt } from '../src/words.ts';
import { blanked, built, fingerprint, onTestnet, verify } from './contract.ts';
import type { Request, Signed } from './r3-sign.ts';

const REWARD = parseEther('5'), FLOOR = 100_000_000n, TOO_DEAR = 1_000_000_000n; // 0.1 gwei, and 1 gwei.
/** Only here. NEAR is asked to expect more than the contract pays, so it has to send the money back. The site and the API refuse a quote like this, and that must stay so. */
const R3_ASKS = parseEther('6');
const HALF_HOUR = 1800, PATIENCE = 3 * 3600; // Seconds. NEAR starts a refund after half an hour. After three hours without the word REFUNDED we stop and ask.
export type Deps = { on: Network; call: typeof fetch; key: Hex; yes?: string; nearKey?: string; say?: (s: string) => void; pause?: (ms: number) => Promise<unknown>; api?: (path: string, body: object) => Promise<{ status: number; body: any }>; save?: (file: string, value: unknown) => void; keep?: string };
export type Paid = { date: string; reward: string; opened: string; approved: string; released: string; payTo: string; seconds: number; zcash?: string; zec?: string };
type Kept = Request & { caseId: number; approved: Hex };

export class RealRun {
  readonly d: Deps; readonly on: Network; readonly chain: Chain; readonly me; readonly keep: string;
  constructor(d: Deps) { this.d = d; this.on = d.on; this.chain = new Chain(d.on, d.call); this.me = privateKeyToAccount(d.key); this.keep = d.keep ?? '.'; }
  say(s: string) { (this.d.say ?? console.log)(s); }
  now() { return Math.floor(Date.now() / 1000); }
  pause(ms: number) { return (this.d.pause ?? ((t) => new Promise((r) => setTimeout(r, t))))(ms); }
  stop(why: string): never { throw new Error(`Stopped. ${why}`); }
  /** The one gate in front of every step that sends something. */
  allow(words: string) { if (this.d.yes !== words) this.stop(`Nothing was sent. This step needs the owner's yes: YES="${words}"`); }
  link(hash: string) { return `${this.on.explorer}/tx/${hash}`; }
  async price() { const p = BigInt(await this.chain.rpc<Hex>('eth_gasPrice', [])), use = p > FLOOR ? p : FLOOR; if (use > TOO_DEAR) this.stop(`Gas costs ${formatGwei(use)} gwei now, far more than planned. Nothing was sent.`); return use; }
  /** Rehearses, sends once and waits. When the answer is unclear it stops, and never sends again by itself. */
  async send(what: string, to: Hex | undefined, data: Hex): Promise<{ hash: Hex; logs: Log[] }> {
    const tx = { from: this.me.address, ...(to ? { to } : {}), data }, [gas, nonce, gasPrice] = await Promise.all([this.chain.rpc<Hex>('eth_estimateGas', [tx]), this.chain.rpc<Hex>('eth_getTransactionCount', [this.me.address, 'pending']), this.price()]);
    const raw = await this.me.signTransaction({ type: 'legacy', chainId: this.on.chain, nonce: Number(nonce), gasPrice, gas: (BigInt(gas) * 12n) / 10n, to, data }), hash = keccak256(raw); this.say(`${what}: ${this.link(hash)}`);
    await Promise.allSettled(this.on.servers.map((s) => this.chain.rpc('eth_sendRawTransaction', [raw], [s]))); // The same signed bytes to both. They carry one number, so they count once.
    for (let i = 0; i < 60; i++) { const r = await this.chain.firstReal<{ status: Hex; logs: Log[] }>('eth_getTransactionReceipt', [hash]); if (r) { if (r.status !== '0x1') this.stop(`BNB Chain refused that transaction: ${this.link(hash)}`); return { hash, logs: r.logs }; } await this.pause(1500); }
    return this.stop(`There is no receipt for ${hash}. Look it up before doing anything else. Nothing is sent again.`);
  }
  async facts(caseId: number): Promise<CaseFacts> { return read('getCase', await this.chain.view(this.on.contract, ask('getCase', [caseId])))[0]; }
  async tokens(who: Hex) { return BigInt(await this.chain.view(this.on.token, encodeFunctionData({ abi: TOKEN, functionName: 'balanceOf', args: [who] }))); }
  /** A recent event of this case. The public servers only search the last 75 minutes or so. */
  async event(name: 'CaseOpened' | 'TipApproved' | 'RewardPaid', caseId: number): Promise<{ hash: Hex; at: number; args: any } | undefined> {
    const head = Number(await this.chain.rpc<Hex>('eth_blockNumber', [])), logs = await this.chain.firstReal<Log[]>('eth_getLogs', [{ address: this.on.contract, fromBlock: hexOf(Math.max(0, head - 9_500)), toBlock: 'latest', topics: encodeEventTopics({ abi: OFFRECORD, eventName: name, args: { caseId } as never }) }], (l) => l.length > 0), e = parseEventLogs({ abi: OFFRECORD, eventName: name, logs: logs ?? [] })[0]; if (!e) return undefined;
    const b = await this.chain.firstReal<{ timestamp: Hex }>('eth_getBlockByNumber', [hexOf(e.blockNumber!), false]); return { hash: e.transactionHash!, at: Number(b!.timestamp), args: e.args };
  }
  async found(name: 'CaseOpened' | 'TipApproved', caseId: number) { return (await this.event(name, caseId)) ?? this.stop(`The public servers no longer find ${name} for case ${caseId}. Start this step within an hour of opening the case.`); }
  /** The case that the owner opened for this run, exactly as planned. */
  async ours(caseId: number): Promise<CaseFacts> { const c = await this.facts(caseId); if (c.reward !== REWARD) this.stop(`Case ${caseId} has ${usdt(c.reward)} USDT in it. The plan says 5.00.`); return c; }
  async until<T>(what: string, look: () => Promise<T | undefined | false>, seconds: number, every = 5000): Promise<T> { const end = this.now() + seconds; for (;;) { const v = await look(); if (v) return v; if (this.now() > end) this.stop(what); await this.pause(every); } }

  async look() {
    const [gas, price] = await Promise.all([this.chain.rpc<Hex>('eth_getBalance', [this.me.address, 'latest']), this.price()]); this.say(`${this.on.name}. Contract: ${ready(this.on) ? this.on.contract : 'not there yet'}. Gas price: ${formatGwei(price)} gwei.`);
    this.say(`Gas wallet of this script: ${this.me.address}, ${formatEther(BigInt(gas))} BNB. It needs about ${formatEther(price * 2_700_000n)} BNB for the contract, the tip in R1 and the claims in R1 and R3.`);
  }
  /** Both fingerprints. Anything but the same code is refused before a transaction exists. */
  same(mine: Hex, testnet: Hex) { this.say(`Fingerprint on the test network: ${fingerprint(testnet)}`); this.say(`Fingerprint for ${this.on.name}: ${fingerprint(mine)}`); if (mine !== testnet) this.stop('They differ, so this is not the contract we tested. Nothing was sent.'); this.say('They are the same: same source, same compiler, same settings.'); }
  /** Asks the network what putting the contract there would cost, without sending anything. */
  async rehearse(bytecode: Hex) { const gas = BigInt(await this.chain.rpc<Hex>('eth_estimateGas', [{ from: this.me.address, data: this.creation(bytecode), gasPrice: '0x0' }])), price = await this.price(); this.say(`Rehearsed on ${this.on.name}, nothing sent: the contract needs ${gas} gas, about ${formatEther(gas * price)} BNB.`); }
  creation(bytecode: Hex) { return `${bytecode}${encodeAbiParameters([{ type: 'address' }, { type: 'uint96' }], [this.on.token, parseEther('100')]).slice(2)}` as Hex; }
  async deploy(bytecode: Hex, testnet: Hex): Promise<{ address: Hex; transaction: Hex }> {
    this.allow('deploy'); this.same(bytecode, testnet); const nonce = Number(await this.chain.rpc<Hex>('eth_getTransactionCount', [this.me.address, 'pending'])), address = getContractAddress({ from: this.me.address, nonce: BigInt(nonce) }), max = parseEther('100');
    const { hash } = await this.send('The contract', undefined, this.creation(bytecode));
    for (const server of this.on.servers) { const one = async (name: 'token' | 'maxReward') => this.chain.rpc<Hex>('eth_call', [{ to: address, data: encodeFunctionData({ abi: OFFRECORD, functionName: name }) }, 'latest'], [server]); if (BigInt(await one('token')) !== BigInt(this.on.token) || BigInt(await one('maxReward')) !== max) this.stop(`${server} shows other settings in ${address}.`); if (blanked(await this.chain.rpc<Hex>('eth_getCode', [address, 'latest'], [server])) !== blanked(built().deployedBytecode)) this.stop(`${server} shows other code at ${address}.`); }
    this.say(`The contract is at ${address}. Both servers show our code, the right token and the 100 USDT limit. It has no owner.`); return { address, transaction: hash };
  }

  /** Everything about case 1 is public on purpose. Its code is made here, kept in an ignored file until the claim has landed, and then deleted. */
  async r1(caseId: number, payTo: Hex): Promise<Paid> {
    this.allow('R1 5 USDT'); if (!/^0x[0-9a-fA-F]{40}$/.test(payTo)) this.stop('That is not a wallet address.'); const file = `${this.keep}/.env.r1`, old = existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as { caseId: number; tipId: number; code: string }) : undefined; if (old && old.caseId !== caseId) this.stop(`${file} still holds the code of case ${old.caseId}. Finish that one first.`);
    const c = await this.ours(caseId), opened = await this.found('CaseOpened', caseId), code = old?.code ?? newCode(), k = keysFrom(readCode(code)), claimKey = k.account.address; let tipId = old?.tipId ?? 0;
    if (!tipId) {
      if (c.state !== State.Open) this.stop(`Case ${caseId} is not open.`); writeFileSync(file, JSON.stringify({ caseId, tipId: 0, code }), { mode: 0o600 });
      const envelope = seal({ message: 'Case 1 is a test with our own money. This tip is paid the ordinary way, to a plain wallet, so that anyone can follow it.', lockKey: k.lockKey, inboxKey: fromHex(c.inboxKey), bound: { chainId: this.on.chain, contract: this.on.contract, caseId, claimKey, lockHash: `0x${'0'.repeat(64)}` } });
      const r = await this.send('The tip', this.on.contract, encodeFunctionData({ abi: OFFRECORD, functionName: 'postTip', args: [caseId, claimKey, `0x${'0'.repeat(64)}`, toHex(envelope)] })); tipId = Number(parseEventLogs({ abi: OFFRECORD, eventName: 'TipPosted', logs: r.logs })[0]!.args.tipId); writeFileSync(file, JSON.stringify({ caseId, tipId, code }), { mode: 0o600 });
    }
    this.say(`OWNER: approve tip ${tipId} of case ${caseId} on /desk now.`); await this.until(`Nobody approved tip ${tipId} for an hour. The reward is still locked. Run this step again after approving it.`, async () => { const x = await this.facts(caseId); if (x.state === State.Approved && x.approvedTip !== tipId) this.stop('Another tip was approved.'); return x.state === State.Approved; }, 3600);
    const approved = await this.found('TipApproved', caseId), had = await this.tokens(payTo), claim = { tipId, payTo, validUntil: this.now() + 1200, lockKey: toHex(k.lockKey) }, signature = await k.account.signTypedData(claimTypedData(this.on.chain, this.on.contract, claim)), sent = this.now();
    const released = (await this.send('The payout', this.on.contract, encodeFunctionData({ abi: OFFRECORD, functionName: 'claim', args: [tipId, payTo, claim.validUntil, claim.lockKey, signature] }))).hash, seconds = Math.max(1, this.now() - sent); rmSync(file); await this.until('The wallet does not show the reward yet. Look before going on.', async () => (await this.tokens(payTo)) >= had + REWARD, 60);
    const done: Paid = { date: new Date(this.now() * 1000).toISOString(), reward: '5.00', opened: opened.hash, approved: approved.hash, released, payTo, seconds }; this.d.save?.('ordinary', done); this.say(`R1 is done. 5.00 ${this.on.tokenName} is in ${payTo}.`); return done;
  }

  /** Only watches. The owner does everything in case 2 on the live site, over the private line. */
  async r2(caseId: number): Promise<Paid> {
    await this.ours(caseId); const opened = await this.found('CaseOpened', caseId); this.say(`Watching case ${caseId}. OWNER: send a tip on the live site, approve it on /desk, then claim it with your code and a new Zcash address.`);
    await this.until('Nothing was approved for an hour.', async () => (await this.facts(caseId)).state !== State.Open, 3600); const approved = await this.found('TipApproved', caseId); this.say(`Approved: ${this.link(approved.hash)}`);
    const paid = await this.until('Nobody claimed for an hour. The reward is still locked.', () => this.event('RewardPaid', caseId), 3600); this.say(`Released: ${this.link(paid.hash)}`); const base = { date: new Date(paid.at * 1000).toISOString(), reward: '5.00', opened: opened.hash, approved: approved.hash, released: paid.hash, payTo: paid.args.payTo as string };
    if (!this.on.near) { this.say('NEAR has no test network, so the swap is simulated and there is nothing more to see.'); return { ...base, seconds: 0 }; }
    const near = await this.nearSays(paid.args.payTo, ['SUCCESS', 'REFUNDED', 'FAILED']); if (near?.word !== 'SUCCESS') this.stop(`NEAR's word is ${near?.word ?? 'still not final after three hours'}. This run is not saved as a payout. If it says REFUNDED, /claim offers to try again.`);
    const done: Paid = { ...base, seconds: this.now() - paid.at, zcash: near!.zcash, zec: near!.zec }; this.d.save?.('offrecord', done); this.say(`NEAR says it sent ${near!.zec} ZEC, ${Math.round(done.seconds / 60)} minutes after the release. OWNER: only your wallet can tell. Do you see it?`); return done;
  }
  /** Follows NEAR's own word for one deposit address, and prints each change. Undefined when none of these words came in time. */
  async nearSays(payTo: string, last: string[], from = this.now()) {
    let was = ''; for (;;) { const s = await status({ key: this.d.nearKey, privateRoute: true, call: this.d.call }, payTo).catch(() => undefined); if (s && s.word !== was) { was = s.word; this.say(`${Math.round((this.now() - from) / 60)} min: NEAR says ${was}.`); } if (s && last.includes(s.word)) return s; if (this.now() - from > PATIENCE) return undefined; await this.pause(20_000); }
  }

  // ---------- R3: a refund, caused on purpose ----------
  /** Asks for the quote and makes the file for the owner's computer. Nothing is signed or sent here. The owner's Zcash address is read from the ignored file .env.r3 and never printed. */
  async r3Quote(caseId: number, zecText = existsSync(`${this.keep}/.env.r3`) ? readFileSync(`${this.keep}/.env.r3`, 'utf8') : ''): Promise<string> {
    const c = await this.ours(caseId); if (c.state !== State.Approved) this.stop(`Approve the tip of case ${caseId} on /desk first.`); const approved = await this.found('TipApproved', caseId), tipId = c.approvedTip, [ids, tips] = read('getTips', await this.chain.view(this.on.contract, ask('getTips', [caseId, 0n, 50n]))), claimKey = tips[ids.indexOf(tipId)]!.claimKey, made = this.now();
    let zec = '', q: any = null, payTo: Hex;
    if (this.on.near) {
      const z = checkZcashAddress(zecText); if (!z.ok || !mayPay(this.on, z.address)) this.stop('Put the owner\'s own new Zcash address (u1…) in .env.r3 first. The two practice addresses belong to nobody and are refused.'); zec = (z as { address: string }).address;
      q = await quote({ key: this.d.nearKey, privateRoute: true, call: this.d.call }, { reward: R3_ASKS, recipient: zec, refundTo: claimKey, company: c.company, now: made }); payTo = checkQuote(q, { reward: R3_ASKS, recipient: zec, refundTo: claimKey, now: made }).payTo;
      if (BigInt(q.quote.minAmountIn) <= c.reward) this.stop('NEAR would accept 5 USDT for this quote, so it would swap it and not refund it.');
    } else payTo = `0x${toHex(crypto.getRandomValues(new Uint8Array(20))).slice(2)}`;
    const request: Request = { chain: this.on.chain, contract: this.on.contract, tipId, claimKey, payTo, zec, asks: String(R3_ASKS), made, quote: q }, out = `${this.keep}/dist/r3-sign.mjs`; writeFileSync(`${this.keep}/.env.r3.json`, JSON.stringify({ ...request, caseId, approved: approved.hash } satisfies Kept), { mode: 0o600 }); mkdirSync(`${this.keep}/dist`, { recursive: true });
    await build({ entryPoints: [new URL('./r3-sign.ts', import.meta.url).pathname], outfile: out, bundle: true, platform: 'node', format: 'esm', target: 'node20', legalComments: 'none', logLevel: 'silent', define: { R3_REQUEST: JSON.stringify(request) } });
    this.say(`OWNER: run this file on your laptop within 10 minutes: node r3-sign.mjs. It asks for your code, and sends nothing anywhere. Then send me the one line it prints.`); return out;
  }
  /** Sends the owner's signed claim straight to the contract. After that it only looks. It never changes a rule, and never sends again. */
  async r3(signed: Signed): Promise<{ how: 'refunded' | 'simulated'; came: bigint }> {
    this.allow('R3 5 USDT'); const kept = JSON.parse(readFileSync(`${this.keep}/.env.r3.json`, 'utf8')) as Kept, api = this.d.api ?? this.stop('No API to ask.'); const { tipId, payTo, validUntil, lockKey, signature } = signed;
    if (tipId !== kept.tipId || payTo.toLowerCase() !== kept.payTo.toLowerCase()) this.stop('That line belongs to another quote. Nothing was sent.'); if (this.now() - kept.made > 1200 || this.now() > validUntil - 60) this.stop('The quote or the signature is too old. Nothing was sent. Make a new quote.');
    if ((await recoverTypedDataAddress({ ...claimTypedData(this.on.chain, this.on.contract, { tipId, payTo, validUntil, lockKey }), signature })).toLowerCase() !== kept.claimKey.toLowerCase()) this.stop('The code of this tip did not sign that line. Nothing was sent.');
    const c = await this.ours(kept.caseId); if (c.state !== State.Approved || c.approvedTip !== tipId) this.stop('That tip is not waiting for its claim. Nothing was sent.'); const h = (await api('health', { chain: this.on.chain })).body as { searched?: number }; if (this.now() - (h.searched ?? 0) > 900) this.stop('Our API has not searched for payouts in the last 15 minutes, so it could miss this one. Nothing was sent.');
    const { hash } = await this.send('The claim', this.on.contract, encodeFunctionData({ abi: OFFRECORD, functionName: 'claim', args: [tipId, payTo, validUntil, lockKey, signature] })), at = this.now(); this.say('OWNER: OPEN /claim NOW, with your code, and leave it open. Our API saves the payout when you do.');
    // The five questions that the owner signed cover the time until NEAR starts the refund.
    const saved = await this.until('Our API has not saved this payout, and NEAR is about to start the refund. The money is safe with your code. Nothing else is sent.', async () => { const q = signed.questions.find((x) => Math.abs(x.time - this.now()) < 280), r = q && (await api('payout', { chain: this.on.chain, tipId, ...q }).catch(() => undefined)); return r?.status === 200 && r.body.transaction === hash && r; }, HALF_HOUR - 120 - (this.now() - kept.made), 10_000);
    this.say(`Confirmed: our API saved this payout ${Math.max(1, Math.round((this.now() - at) / 60))} min after the claim, ${Math.round((kept.made + HALF_HOUR - this.now()) / 60)} min before NEAR starts the refund.`); if (!this.on.near) { this.say(`Our API says ${saved.body.status}. NEAR has no test network, so the refund can't be rehearsed here.`); return { how: 'simulated', came: 0n }; }
    const near = await this.nearSays(payTo, ['REFUNDED', 'SUCCESS', 'FAILED'], at), came = await this.tokens(kept.claimKey as Hex); if (near?.word !== 'REFUNDED') this.stop(`NEAR's word is ${near?.word ?? 'not REFUNDED after three hours'}. ${usdt(came)} USDT is at the code's address. No rule is changed and nothing more is sent. Ask the owner.`);
    if (came < (REWARD * 95n) / 100n) await this.until('NEAR says REFUNDED, but the money is not at the code\'s address after ten minutes. Ask the owner.', async () => (await this.tokens(kept.claimKey as Hex)) >= (REWARD * 95n) / 100n, 600); const back = await this.tokens(kept.claimKey as Hex);
    this.d.save?.('refund', { date: new Date(at * 1000).toISOString(), about: 'Caused on purpose: NEAR was asked to expect 6 USDT, and the contract paid 5.', reward: '5.00', asked: '6.00', approved: kept.approved, released: hash, payTo, word: 'REFUNDED', minutes: Math.round((this.now() - at) / 60), back: usdt(back), kept: usdt(REWARD - back) });
    this.say(`${refundWords(REWARD, back)} OWNER: /claim should now say that the swap didn't go through. Press "Try again" there, with your second new Zcash address.`); return { how: 'refunded', came: back };
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const test = process.env.RUN === 'testnet', on = NETWORKS[test ? 97 : 56], key = (test ? process.env.TEST_STRANGER_KEY : process.env.RUN_KEY_BSC) as Hex | undefined, [step, a, b] = process.argv.slice(2);
  if (!key) { console.log(test ? 'TEST_STRANGER_KEY is not in .env.' : 'RUN_KEY_BSC is not in .env, so there is no gas wallet for the real runs yet. Nothing was sent.'); process.exit(1); }
  const save = (what: string, value: unknown) => { if (test) return console.log('Rehearsal, not saved:', what); const f = what === 'refund' ? 'docs/evidence/refund.json' : 'docs/evidence/payouts.json'; writeFileSync(f, JSON.stringify(what === 'refund' ? value : { ...JSON.parse(readFileSync(f, 'utf8')), [what]: value }, null, 2) + '\n'); console.log(`Saved in ${f}.`); };
  const api = async (path: string, body: object) => { const r = await fetch(`${API_ORIGIN}/v1/${path}${path === 'health' ? `?chain=${on.chain}` : ''}`, path === 'health' ? {} : { method: 'POST', body: JSON.stringify(body) }); return { status: r.status, body: await r.json() }; };
  const run = new RealRun({ on, call: fetch, key, yes: process.env.YES, nearKey: process.env.ONECLICK_API_KEY, api, save });
  try {
    const check = async (address: Hex, tx: Hex) => console.log(`Verified on Sourcify, exact match: ${await verify(on.chain, address, tx, fetch)}`), saved = 'docs/evidence/deploy-56.json';
    if (step !== 'deploy' && step !== 'verify' && step && !ready(on)) run.stop('The contract is not on BNB Chain yet.');
    if (!step) { await run.look(); run.same(built().bytecode, await onTestnet(fetch)); if (!ready(on)) await run.rehearse(built().bytecode); }
    else if (step === 'verify') { const { offrecord: d } = test ? { offrecord: { address: a as Hex, transaction: b as Hex } } : (JSON.parse(readFileSync(saved, 'utf8')) as { offrecord: { address: Hex; transaction: Hex } }); await check(d.address, d.transaction); }
    else if (step === 'deploy') { if (!test && (ready(on) || existsSync(saved))) run.stop('The contract is already there.'); const r = await run.deploy(built().bytecode, await onTestnet(fetch)); if (!test) writeFileSync(saved, JSON.stringify({ chain: 56, date: new Date().toISOString().slice(0, 10), maxReward: '100 USDT', fingerprint: fingerprint(built().bytecode), offrecord: r }, null, 2) + '\n'); await check(r.address, r.transaction); }
    else if (step === 'R1') await run.r1(Number(a), b as Hex);
    else if (step === 'R2') await run.r2(Number(a));
    else if (step === 'R3-quote') await run.r3Quote(Number(a));
    else if (step === 'R3') await run.r3(JSON.parse(readFileSync(a!, 'utf8')) as Signed);
    else run.stop(`There is no step called ${step}.`);
  } catch (e) { console.error((e as Error).message); process.exit(1); }
}

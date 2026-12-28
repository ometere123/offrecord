// A small copy of the whole world for the browser tests: both chains, our API, NEAR's service and Nym. It runs on this computer and spends nothing.
// The pages, the API and the contract are the real ones. The chains are Hardhat's simulation. NEAR's quotes are genuine and saved. Nym's worker is a stand-in.
import { spawn, type ChildProcess } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { createServer, get as httpGet, type Server } from 'node:http';
import { network } from 'hardhat';
import { encodeAbiParameters, encodeFunctionData, parseEther, parseEventLogs, stringToHex, type Hex, type Log } from 'viem';
import { generatePrivateKey, privateKeyToAccount, type PrivateKeyAccount } from 'viem/accounts';
import { x25519 } from '@noble/curves/ed25519.js';
// @ts-expect-error The package has this file but no public name for it.
import { multicall3Bytecode } from '../node_modules/viem/_esm/constants/contracts.js';
import { ask, OFFRECORD, read, TOKEN } from '../src/abi.ts';
import { fromHex, toHex } from '../src/core/bytes.ts';
import { keysFrom, newCode, readCode } from '../src/core/code.ts';
import { inboxMessage, inboxSecretFrom, seal } from '../src/core/envelope.ts';
import { makeStamp } from '../src/core/stamp.ts';
import { Relay, type Answer, type Store } from '../src/server/relay.ts';
import { API_ORIGIN, ECHO_ORIGIN, NEAR_ORIGIN, NETWORKS, type Network } from '../src/settings.ts';
import type { Browser } from './browsers.ts';

export const TEST_CONTRACT_56 = '0x56000000000000000000000000000000000000f1', DIST = '.next-test', EXIT = '203.0.113.9';
const HELPER = '0xcA11bde05977b3631167028862bE2a173976CA11', DAY = 86_400, pause = (ms: number) => new Promise((yes) => setTimeout(yes, ms));
export type Asked = { url: string; init: { method?: string; body?: string } };
export type Plan = { setup?: string; silent?: true; silentAfter?: number; dieAfter?: number };
type Rpc = { id: number; method: string; params?: unknown[] };

export const shelf = (): Store & { all: Map<string, unknown>; ring?: () => void } => {
  const all = new Map<string, unknown>(); let at: number | null = null;
  return { all, get: async <T>(k: string) => all.get(k) as T, put: async (k, v) => void all.set(k, v), delete: async (k) => all.delete(k), list: async <T>({ prefix, limit = 999 }: { prefix: string; limit?: number }) => new Map([...all].filter(([k]) => k.startsWith(prefix)).slice(0, limit)) as Map<string, T>, getAlarm: async () => at,
    async setAlarm(when) { at = when; setTimeout(() => { at = null; this.ring?.(); }, Math.max(0, when - Date.now())).unref(); } };
};

export class World {
  chains = new Map<number, { request(q: { method: string; params?: unknown[] }): Promise<any> }>(); relays = new Map<number, Relay>(); shelves = new Map<number, ReturnType<typeof shelf>>();
  base = ''; asked: Asked[] = []; direct: Asked[] = []; plans: Plan[] = []; openings: { name: string; password: string; secure: boolean }[] = []; #servers: Server[] = []; #next?: ChildProcess; #shift = 0; #now = Date.now;
  /** A test can put its own answer in front of the real one. Return undefined to let the request through. "lost" means the line died and no answer came back. */
  meddle: ((a: Asked) => Promise<{ status: number; body: string } | 'lost' | undefined> | { status: number; body: string } | 'lost' | undefined) | undefined;
  /** True makes a BNB Chain server refuse this call from our API, as public servers do under load. */
  busy: ((method: string) => boolean) | undefined;
  /** Plays a BNB Chain server that is behind: what it still answers to one question, or undefined for the real answer. Our API and the pages ask the same servers. */
  behind: ((server: string, q: Rpc) => unknown) | undefined;
  /** True makes this BNB Chain server refuse this method, for our API and for the pages. */
  refuses: ((server: string, method: string) => boolean) | undefined;
  /** While this is waiting, the page's own code has not arrived yet, as on a slow phone. */
  slow: Promise<unknown> | undefined;
  /** How many of the site's files are on their way to the browser right now. */
  onTheWay = 0;
  /** What NEAR's service answers. The tests change it. */
  near: { quote: (body: any) => { status: number; json: unknown }; status: (address: string, withKey: boolean) => { status: number; json: unknown } } = { quote: () => ({ status: 500, json: {} }), status: () => ({ status: 404, json: { message: 'not found' } }) };

  /** at: the time everybody's clock shows, in seconds. Needed for the saved NEAR quotes, which are only valid for a short time. */
  static async start(at?: number): Promise<World> {
    const w = new World(); if (at) { w.#shift = at * 1000 - Date.now(); Date.now = () => w.#now() + w.#shift; }
    NETWORKS[56].contract = TEST_CONTRACT_56;
    for (const chain of [97, 56] as const) {
      const on = NETWORKS[chain], { provider } = await network.create({ network: 'local', override: { chainId: chain, initialDate: new Date(Date.now() - 60_000), throwOnTransactionFailures: false, allowBlocksWithSameTimestamp: true } as never }), request = (method: string, params: unknown[] = []) => provider.request({ method, params }) as Promise<any>;
      const put = async (at: Hex, creation: Hex) => request('hardhat_setCode', [at, await request('eth_call', [{ data: creation }, 'latest'])]), code = (p: string) => JSON.parse(readFileSync(`artifacts/contracts/${p}.json`, 'utf8')).bytecode as Hex;
      await put(HELPER, multicall3Bytecode); await put(on.token, code('test/MockUSDT.sol/MockUSDT'));
      await put(on.contract, `${code('Offrecord.sol/Offrecord')}${encodeAbiParameters([{ type: 'address' }, { type: 'uint96' }], [on.token, parseEther('100')]).slice(2)}`);
      const keys = { RELAY_KEY_TESTNET: generatePrivateKey(), RELAY_KEY_BSC: generatePrivateKey(), PRACTICE_COMPANY_KEY: generatePrivateKey() }; for (const k of Object.values(keys)) await request('hardhat_setBalance', [privateKeyToAccount(k).address, '0x56BC75E2D63100000']);
      const store = shelf(), relay = new Relay(store, { ...keys, ONECLICK_API_KEY: 'test', PRIVATE_ROUTE: 'on' }, chain, ((url: string, init?: RequestInit) => w.serverCall(String(url), init)) as typeof fetch); store.ring = () => void relay.alarm().catch(() => {});
      w.chains.set(chain, { request: ({ method, params }) => request(method, params) }); w.relays.set(chain, relay); w.shelves.set(chain, store);
    }
    return w;
  }
  net(chain: 56 | 97): Network { return NETWORKS[chain]; }

  // ---------- who answers what ----------
  async #rpc(chain: number, q: Rpc) {
    try { return { jsonrpc: '2.0', id: q.id, result: await this.chains.get(chain)!.request({ method: q.method, params: q.params }) }; }
    catch (e) { const x = e as { code?: number; message: string; data?: unknown }; return { jsonrpc: '2.0', id: q.id, error: { code: x.code ?? -32000, message: x.message, data: x.data } }; }
  }
  /** What the real public servers refuse, as measured on BNB Chain on 26 December 2026. The first refuses every event search. The second goes back 10,078 blocks (about 75 minutes), for events and for receipts. */
  async #refused(origin: string, chain: 56 | 97, q: Rpc): Promise<{ code: number; message: string } | undefined> {
    const first = NETWORKS[chain].servers[0] === origin, archive = { code: -32602, message: 'Archive requests require a personal token.' }; if (this.refuses?.(origin, q.method)) return { code: -32005, message: 'limit exceeded' };
    if (q.method !== 'eth_getLogs' && (first || q.method !== 'eth_getTransactionReceipt')) return undefined; if (first) return { code: -32005, message: 'limit exceeded' };
    const p = this.chains.get(chain)!, head = Number(await p.request({ method: 'eth_blockNumber' })), oldest = head - 10_078;
    if (q.method === 'eth_getTransactionReceipt') { const r = await p.request({ method: q.method, params: q.params }).catch(() => null); return r && Number(r.blockNumber) < oldest ? archive : undefined; }
    const { fromBlock, toBlock } = q.params![0] as { fromBlock: Hex; toBlock: Hex }, to = toBlock === 'latest' as string ? head : Number(toBlock); return Number(fromBlock) < oldest ? archive : to - Number(fromBlock) > 10_000 ? { code: -32602, message: 'query exceeds max block range 10000' } : undefined;
  }
  /** Moves everybody's clock on, five minutes at a time. BNB Chain makes about 667 blocks in five minutes, and Cloudflare rings our API's alarm once. */
  async later(seconds: number) {
    for (let s = 0; s < seconds; s += 300) { this.#shift += 300_000; for (const [chain, p] of this.chains) { await p.request({ method: 'evm_setNextBlockTimestamp', params: [`0x${Math.floor(Date.now() / 1000).toString(16)}`] }); await p.request({ method: 'evm_mine' }); await p.request({ method: 'hardhat_mine', params: ['0x29a', '0x0'] }); await this.relays.get(chain)!.alarm(); } }
  }
  async chainAnswer(origin: string, body: string): Promise<string> { const chain: 56 | 97 = NETWORKS[97].servers.includes(origin) ? 97 : 56, q = JSON.parse(body) as Rpc | Rpc[]; await this.tick(chain); const one = async (x: Rpc) => { const no = await this.#refused(origin, chain, x); if (no) return { jsonrpc: '2.0', id: x.id, error: no }; const old = this.behind?.(origin, x); return old === undefined ? this.#rpc(chain, x) : { jsonrpc: '2.0', id: x.id, result: old }; }; return JSON.stringify(Array.isArray(q) ? await Promise.all(q.map(one)) : await one(q)); }
  /** A simulated chain stands still when nothing happens. This keeps its clock near ours. */
  async tick(chain: number) { const p = this.chains.get(chain)!, b = await p.request({ method: 'eth_getBlockByNumber', params: ['latest', false] }), now = Math.floor(Date.now() / 1000); if (now - Number(b.timestamp) > 5) { await p.request({ method: 'evm_setNextBlockTimestamp', params: [`0x${now.toString(16)}`] }).catch(() => {}); await p.request({ method: 'evm_mine' }).catch(() => {}); } }
  #near(path: string, body: string | undefined, key: boolean) { return path.startsWith('/v0/quote') ? this.near.quote(JSON.parse(body ?? '{}')) : path.startsWith('/v0/status') ? this.near.status(new URLSearchParams(path.split('?')[1]).get('depositAddress') ?? '', key) : { status: 200, json: {} }; }
  /** What our API reaches when it calls out. */
  async serverCall(url: string, init?: RequestInit): Promise<Response> { const u = new URL(url); if (u.origin === NEAR_ORIGIN) { const a = this.#near(u.pathname + u.search, init?.body as string, !!(init?.headers as Record<string, string>)?.['X-API-Key']); return new Response(JSON.stringify(a.json), { status: a.status }); } if (this.busy?.(JSON.parse(String(init?.body)).method)) return new Response('{"error":{"code":-32005,"message":"limit exceeded"}}', { status: 429 }); return new Response(await this.chainAnswer(u.origin, String(init?.body))); }
  /** What a page reaches through the private line. */
  async throughNym(a: Asked): Promise<{ status: number; body: string } | { lost: true }> {
    this.asked.push(a); const mine = await this.meddle?.(a); if (mine === 'lost') return { lost: true }; if (mine) return mine; const u = new URL(a.url);
    if (u.origin === API_ORIGIN) { const body = a.init.body ? JSON.parse(a.init.body) : {}, r = await this.api(u.pathname.replace('/v1/', ''), body); return { status: r.status, body: JSON.stringify(r.body) }; }
    if (u.origin === ECHO_ORIGIN) return { status: 200, body: EXIT };
    if (u.origin === NEAR_ORIGIN) { const r = this.#near(u.pathname + u.search, a.init.body, false); return { status: r.status, body: JSON.stringify(r.json) }; }
    if ([...NETWORKS[97].servers, ...NETWORKS[56].servers].includes(u.origin)) return { status: 200, body: await this.chainAnswer(u.origin, a.init.body!) };
    throw new Error(`The page asked for ${u.origin}, which nobody plays.`);
  }
  /** What a public page reaches with its own connection. */
  async directly(a: Asked): Promise<{ status: number; body: string }> { this.direct.push(a); if (a.init.method === 'OPTIONS') return { status: 204, body: '' }; const mine = await this.meddle?.(a); if (mine && mine !== 'lost') return mine; const u = new URL(a.url); if (u.origin === NEAR_ORIGIN) { const r = this.#near(u.pathname + u.search, undefined, false); return { status: r.status, body: JSON.stringify(r.json) }; } return { status: 200, body: await this.chainAnswer(u.origin, a.init.body!) }; }
  /** The company's browser wallet. */
  async wallet(chain: 56 | 97, q: { method: string; params?: any[] }): Promise<unknown> {
    if (q.method === 'eth_requestAccounts') return [this.company.address]; if (q.method === 'eth_chainId') return `0x${chain.toString(16)}`; if (q.method === 'personal_sign') return this.company.signMessage({ message: { raw: q.params![0] } });
    if (q.method === 'eth_sendTransaction') return (await this.send(chain, this.company, q.params![0].to, q.params![0].data)).transactionHash; throw new Error(`The wallet was asked for ${q.method}.`);
  }
  api(path: string, body: any): Promise<Answer> { return this.relays.get(body.chain ?? 97)!.run(path, body); }

  // ---------- a company, without its page ----------
  company = privateKeyToAccount(generatePrivateKey());
  async send(chain: 56 | 97, from: PrivateKeyAccount, to: Hex, data: Hex): Promise<{ transactionHash: Hex; logs: Log[] }> {
    const p = this.chains.get(chain)!; await this.tick(chain); await p.request({ method: 'hardhat_setBalance', params: [from.address, '0x56BC75E2D63100000'] });
    const nonce = Number(await p.request({ method: 'eth_getTransactionCount', params: [from.address, 'latest'] })), hash = await p.request({ method: 'eth_sendRawTransaction', params: [await from.signTransaction({ type: 'legacy', chainId: chain, nonce, gasPrice: 5_000_000_000n, gas: 5_000_000n, to, data })] });
    const r = await p.request({ method: 'eth_getTransactionReceipt', params: [hash] }); if (r.status !== '0x1') throw new Error('that transaction failed'); return r;
  }
  async inbox(chain: 56 | 97) { return inboxSecretFrom(fromHex(await this.company.signMessage({ message: inboxMessage(chain, NETWORKS[chain].contract) }))); }
  async openCase(chain: 56 | 97, brief = 'Who sold our customer list?\nTell us how it left.', reward = parseEther('5')): Promise<number> {
    const on = NETWORKS[chain], now = Math.floor(Date.now() / 1000); await this.send(chain, this.company, on.token, encodeFunctionData({ abi: TOKEN, functionName: 'mint', args: [this.company.address, reward] })); await this.send(chain, this.company, on.token, encodeFunctionData({ abi: TOKEN, functionName: 'approve', args: [on.contract, reward] }));
    const { logs } = await this.send(chain, this.company, on.contract, encodeFunctionData({ abi: OFFRECORD, functionName: 'openCase', args: [reward, now + 7 * DAY, now + 14 * DAY, toHex(x25519.getPublicKey(await this.inbox(chain))), stringToHex(brief)] })); return Number(parseEventLogs({ abi: OFFRECORD, eventName: 'CaseOpened', logs })[0].args.caseId);
  }
  approve(chain: 56 | 97, tipId: number) { return this.send(chain, this.company, NETWORKS[chain].contract, encodeFunctionData({ abi: OFFRECORD, functionName: 'approve', args: [tipId] })); }
  /** A sealed tip, ready for POST /v1/tip. */
  async sealed(chain: 56 | 97, caseId: number, code = newCode(), message = 'It was the night shift account.', locked = 'Ticket 4471 has the log.') {
    const on = NETWORKS[chain], k = keysFrom(readCode(code)), lockHash = locked ? k.lockHash : (`0x${'0'.repeat(64)}` as Hex), envelope = seal({ message, locked, lockKey: k.lockKey, inboxKey: x25519.getPublicKey(await this.inbox(chain)), bound: { chainId: chain, contract: on.contract, caseId, claimKey: k.account.address, lockHash } });
    return { code, keys: k, body: { chain, caseId, claimKey: k.account.address, lockHash, envelope: toHex(envelope), stamp: makeStamp(caseId, k.account.address, envelope) } };
  }
  async status(chain: 56 | 97, code: string) { const [tipId, tip, c] = read('statusOf', await this.chains.get(chain)!.request({ method: 'eth_call', params: [{ to: NETWORKS[chain].contract, data: ask('statusOf', [keysFrom(readCode(code)).account.address]) }, 'latest'] })); return { tipId, tip, case: c }; }
  async tokens(chain: 56 | 97, who: Hex) { return BigInt(await this.chains.get(chain)!.request({ method: 'eth_call', params: [{ to: NETWORKS[chain].token, data: encodeFunctionData({ abi: TOKEN, functionName: 'balanceOf', args: [who] }) }, 'latest'] })); }

  // ---------- the built site ----------
  async site(): Promise<string> {
    if (!existsSync(`${DIST}/BUILD_ID`)) throw new Error('Build the test site first.');
    const listen = (s: Server) => new Promise<number>((yes) => s.listen(0, '127.0.0.1', () => { this.#servers.push(s); yes((s.address() as { port: number }).port); }));
    const rpc = await listen(createServer(async (q, s) => { let b = ''; for await (const x of q) b += x; const a = await this.chainAnswer(decodeURIComponent(q.url!.slice(1)), b).catch(() => ''); s.writeHead(a ? 200 : 500, { 'content-type': 'application/json' }); s.end(a); }));
    const app = await listen(createServer()); this.#servers.pop()!.close(); await pause(50); // A free port for Next.js.
    this.#next = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '-H', '127.0.0.1', '-p', String(app)], { env: { ...process.env, NODE_ENV: 'production', NEXT_TELEMETRY_DISABLED: '1', TEST_DIST: DIST, TEST_CHAIN: `http://127.0.0.1:${rpc}`, TEST_CLOCK_SHIFT: String(Math.round(this.#shift)), NODE_OPTIONS: `--import=./testing/redirect.mjs` }, stdio: 'ignore' });
    const standIn = Buffer.from(`/* rollup-plugin-web-worker-loader */\n${readFileSync('testing/nym-stand-in.js', 'utf8')}`).toString('base64'), kept = new Map<string, Buffer>();
    // Everything from the site passes through unchanged, except that Nym's own worker code is swapped for the stand-in.
    const front = await listen(createServer((q, s) => { this.onTheWay++; s.on('close', () => this.onTheWay--); httpGet({ host: '127.0.0.1', port: app, path: q.url, headers: { host: q.headers.host ?? '', 'accept-encoding': 'identity' } }, (r) => { const parts: Buffer[] = []; r.on('data', (d) => parts.push(d)); r.on('end', async () => { if (/\.js(\?|$)/.test(q.url!)) await this.slow;
      let b = Buffer.concat(parts); const h = { ...r.headers }; delete h['content-length']; delete h['transfer-encoding'];
      if (b.length > 5e6) { let made = kept.get(q.url!); if (!made) { const t = b.toString('utf8'), i = t.indexOf('Lyogcm9sbHVw'); if (i >= 0) { let j = i; while (/[A-Za-z0-9+/=]/.test(t[j])) j++; made = Buffer.from(t.slice(0, i) + standIn + t.slice(j)); kept.set(q.url!, made); } } b = made ?? b; }
      s.writeHead(r.statusCode!, h); s.end(b); }); }).on('error', () => { s.writeHead(502); s.end(); }); }));
    this.base = `http://127.0.0.1:${front}`; for (let i = 0; i < 100; i++) { if ((await fetch(this.base).catch(() => undefined))?.ok) return this.base; await pause(200); } throw new Error('the site did not start');
  }
  /** Opens a page and plays Nym for it. */
  async visit(b: Browser, path: string, wallet?: 56 | 97) {
    await b.outside((a) => this.directly(a)); await b.go(this.base + path);
    await b.run((shift: number) => { const w = window as any, c = new BroadcastChannel('offrecord-test'); w.__asks = []; c.onmessage = (e: MessageEvent) => { if (e.data.id) w.__asks.push(e.data); }; w.__tell = (a: unknown) => c.postMessage(a); if (shift) { const now = Date.now; Date.now = () => now() + shift; } return true; }, Math.round(this.#shift));
    if (wallet) await b.run(() => { const w = window as any, back = new Map(); new BroadcastChannel('offrecord-test').onmessage = (e) => { const f = back.get(e.data.answer); if (f) e.data.error ? f[1](new Error(e.data.error)) : f[0](e.data.value); };
      const announce = () => w.dispatchEvent(new CustomEvent('eip6963:announceProvider', { detail: { info: { uuid: 'test', name: 'Test Wallet' }, provider: { request: (q: unknown) => new Promise((yes, no) => { const id = crypto.randomUUID(); back.set(id, [yes, no]); w.__asks.push({ id, wallet: q }); }) } } })); w.addEventListener('eip6963:requestProvider', announce); announce(); return true; });
    const mine = Symbol(); b.playing = mine; void (async () => { while (b.playing === mine) { let asks: any[] = []; try { asks = (await b.run(() => (window as any).__asks?.splice(0) ?? [])) as any[]; } catch { if (b.playing !== mine) return; }
      for (const a of asks) { if (a.opening) { this.openings.push(a.opening); await b.run((x: unknown) => (window as any).__tell(x), { answer: a.id, plan: this.plans.shift() ?? {} }); } else if (a.wallet) void this.wallet(wallet!, a.wallet).then((value) => ({ value }), (e) => ({ error: String(e.message) })).then((r) => b.run((x: unknown) => (window as any).__tell(x), { answer: a.id, ...r })); else void this.throughNym({ url: a.url, init: a.init }).catch((e) => ({ status: 599, body: String(e) })).then((r) => b.run((x: unknown) => (window as any).__tell?.(x), { answer: a.id, ...r })).catch(() => {}); } await pause(25); } })();
  }
  async stop() { Date.now = this.#now; this.#next?.kill(); for (const s of this.#servers) { s.closeAllConnections(); s.close(); } }
}

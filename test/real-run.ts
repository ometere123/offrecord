// The script for the runs with real money, played through in the simulation. The laptop file is the real one, and NEAR's 6 USDT quote is genuine and was never paid.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { encodeFunctionData, parseEther, type Hex } from 'viem';
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';
import { OFFRECORD, TOKEN } from '../src/abi.ts';
import type { Signed } from '../scripts/r3-sign.ts';
import { fingerprint, verify } from '../scripts/contract.ts';
import { RealRun, type Deps } from '../scripts/real-run.ts';
import { World } from '../testing/world.ts';

const saved = JSON.parse(readFileSync('testing/near-quotes.json', 'utf8')) as { at: number; code: string; quotes: any[] }, six = saved.quotes[5], TO = six.quote.depositAddress as Hex, KEY = six.quoteRequest.refundTo as Hex, REWARD = parseEther('5'), LEFT = REWARD - BigInt(six.quote.refundFee);
void describe('The script for the real runs', () => {
  let w: World, over = false, dir: string, said: string[], stored: Record<string, any>, word: string, runner: Hex; const now = () => Math.floor(Date.now() / 1000);
  /** What gas costs. On 26 December 2026 it was 0.05 gwei on BNB Chain. */
  const gwei = (n: number) => { w.behind = (_, q) => (q.method === 'eth_gasPrice' ? `0x${Math.round(n * 1e9).toString(16)}` : undefined); };
  beforeEach(async () => {
    over = false; w = await World.start(saved.at + 20); dir = mkdtempSync(`${tmpdir()}/offrecord-run-`); said = []; stored = {}; word = 'PENDING_DEPOSIT'; runner = generatePrivateKey(); gwei(0.05); await w.chains.get(56)!.request({ method: 'hardhat_setNextBlockBaseFeePerGas', params: ['0x0'] }); await w.chains.get(56)!.request({ method: 'hardhat_setBalance', params: [privateKeyToAccount(runner).address, '0x2386f26fc10000'] });
    w.near = { quote: (q) => (q.amount === six.quoteRequest.amount && q.recipient === six.quoteRequest.recipient && q.confidentiality ? { status: 201, json: six } : { status: 400, json: {} }), status: (a, key) => (key && a.toLowerCase() === TO.toLowerCase() ? { status: 200, json: { status: word, swapDetails: {} } } : { status: 404, json: { message: 'not found' } }) };
  });
  afterEach(async () => { over = true; rmSync(dir, { recursive: true, force: true }); await w.stop(); });
  const run = (o: Partial<Deps> = {}) => new RealRun({ on: w.net(56), call: ((u: string, i?: RequestInit) => w.serverCall(String(u), i)) as typeof fetch, key: runner, nearKey: 'test', say: (s) => void said.push(s), pause: () => new Promise((r, no) => setTimeout(() => (over ? no(new Error('the test is over')) : r(0)), 30)), api: (path, body) => w.api(path, body), save: (f, v) => { stored[f] = v; }, keep: dir, ...o });
  const sent = async () => Number(await w.chains.get(56)!.request({ method: 'eth_getTransactionCount', params: [privateKeyToAccount(runner).address, 'latest'] })), heard = async (what: RegExp) => { for (let i = 0; i < 300; i++) { const s = said.find((x) => what.test(x)); if (s) return s; await new Promise((r) => setTimeout(r, 30)); } throw new Error(`It never said ${what}. It said: ${said.join(' | ')}`); };
  /** The owner's laptop: the real file, with this test's clock, and with every way to the network cut. */
  const laptop = (file: string, code: string) => new Promise<{ exit: number | null; out: string }>((yes) => {
    const shift = Math.round(Date.now() - performance.timeOrigin - performance.now()), before = `data:text/javascript,${encodeURIComponent(`import net from 'node:net'; const n = Date.now; Date.now = () => n() + ${shift}; net.Socket.prototype.connect = () => process.exit(9); globalThis.fetch = () => process.exit(9);`)}`;
    const p = spawn(process.execPath, ['--import', before, file], { cwd: dir, env: {} as never }); let out = ''; p.stdout.on('data', (d) => { out += d; }); p.stderr.on('data', (d) => { out += d; }); p.on('exit', (exit) => yes({ exit, out })); p.stdin.end(`${code}\n`);
  });
  /** Everything in R3 up to the owner's signed line. */
  const signedLine = async () => {
    const caseId = await w.openCase(56), t = await w.sealed(56, caseId, saved.code), { tipId } = (await w.api('tip', t.body)).body as { tipId: number }; await w.approve(56, tipId);
    const file = await run().r3Quote(caseId, six.quoteRequest.recipient), { exit, out } = await laptop(file, saved.code.toLowerCase()); assert.equal(exit, 0, out); assert.ok(!out.replaceAll('-', '').toUpperCase().includes(saved.code.replaceAll('-', '')), 'the code must not be shown'); await w.relays.get(56)!.alarm();
    return { tipId, file, signed: JSON.parse(out.trim().split('\n').at(-1)!) as Signed, out };
  };

  void it('sends nothing without the owner’s exact words, and puts up a contract that both servers confirm', async () => {
    const code = JSON.parse(readFileSync('artifacts/contracts/Offrecord.sol/Offrecord.json', 'utf8')).bytecode as Hex, caseId = await w.openCase(56), pay = privateKeyToAccount(generatePrivateKey()).address;
    for (const yes of [undefined, 'yes', 'R1 50 USDT']) { await assert.rejects(run({ yes }).deploy(code, code), /Nothing was sent/); await assert.rejects(run({ yes }).r1(caseId, pay), /Nothing was sent/); await assert.rejects(run({ yes }).r3({} as Signed), /Nothing was sent/); } assert.equal(await sent(), 0); await run().look(); assert.equal(await sent(), 0);
    gwei(3); await assert.rejects(run({ yes: 'deploy' }).deploy(code, code), /far more than planned. Nothing was sent/); assert.equal(await sent(), 0); gwei(0.05);
    const { address } = await run({ yes: 'deploy' }).deploy(code, code); assert.ok(((await w.chains.get(56)!.request({ method: 'eth_getCode', params: [address, 'latest'] })) as string).length > 1000); assert.equal(await sent(), 1);
  });
  void it('refuses to put up a contract that differs from the one on the test network by a single byte', async () => {
    const code = JSON.parse(readFileSync('artifacts/contracts/Offrecord.sol/Offrecord.json', 'utf8')).bytecode as Hex, last = code.slice(-1), other = `${code.slice(0, -1)}${last === '0' ? '1' : '0'}` as Hex; assert.notEqual(fingerprint(code), fingerprint(other));
    await assert.rejects(run({ yes: 'deploy' }).deploy(other, code), /not the contract we tested. Nothing was sent/); await assert.rejects(run({ yes: 'deploy' }).deploy(code, other), /Nothing was sent/); assert.equal(await sent(), 0); await run().rehearse(code); assert.equal(await sent(), 0); assert.match(said.at(-1)!, /nothing sent: the contract needs 1[78]\d{5} gas/);
  });
  void it('calls the source verified only when Sourcify itself shows an exact match', async () => {
    const at = `0x${'56'.repeat(20)}` as Hex, tx = `0x${'ab'.repeat(32)}` as Hex; let match: string | null = null, after = 'exact_match', posts: any[] = [];
    const sourcify = (async (u: string, i?: RequestInit) => { const url = String(u); assert.ok(url.startsWith('https://sourcify.dev/server/v2/')); if (i?.method === 'POST') { posts.push(JSON.parse(String(i.body))); return Response.json({ verificationId: 'job' }); } if (url.endsWith('/verify/job')) { match = after; return Response.json({ isJobCompleted: true, contract: { match } }); } return Response.json({ match }); }) as typeof fetch, no = async () => {};
    assert.equal(await verify(56, at, tx, sourcify, no), `https://repo.sourcify.dev/56/${at}`); assert.equal(posts[0].contractIdentifier, 'project/contracts/Offrecord.sol:Offrecord'); assert.equal(posts[0].creationTransactionHash, tx); assert.doesNotMatch(JSON.stringify(posts[0]), /\/home\/|\/tmp\//); await verify(56, at, tx, sourcify, no); assert.equal(posts.length, 1, 'asks once');
    match = null; after = 'match'; await assert.rejects(verify(56, at, tx, sourcify, no), /does not show an exact match/);
  });
  void it('R1: posts the tip, waits for the owner’s approval, pays the plain wallet, and deletes the code', async () => {
    const pay = privateKeyToAccount(generatePrivateKey()).address, caseId = await w.openCase(56), going = run({ yes: 'R1 5 USDT' }).r1(caseId, pay), quiet = going.catch(() => {}), tipId = Number(/tip (\d+)/.exec(await heard(/approve tip/))![1]); assert.equal(statSync(`${dir}/.env.r1`).mode & 0o777, 0o600); await w.approve(56, tipId); await going; void quiet;
    assert.equal(await w.tokens(56, pay), REWARD); assert.equal(existsSync(`${dir}/.env.r1`), false); assert.equal(stored.ordinary.payTo, pay); for (const k of ['opened', 'approved', 'released']) assert.match(stored.ordinary[k], /^0x[0-9a-f]{64}$/); assert.doesNotMatch(said.join(), /([0-9A-Z]{4}-){6}/); await assert.rejects(run({ yes: 'R1 5 USDT' }).r1(await w.openCase(56, undefined, parseEther('6')), pay), /The plan says 5.00/);
  });
  void it('R2: only watches, and saves a payout when NEAR says SUCCESS', async () => {
    const { signed, tipId } = await signedLine(), going = run().r2(1); going.catch(() => {}); await heard(/Approved/); await w.send(56, w.company, w.net(56).contract, encodeFunctionData({ abi: OFFRECORD, functionName: 'claim', args: [tipId, signed.payTo, signed.validUntil, signed.lockKey, signed.signature] })); await heard(/Released/); word = 'SUCCESS'; await going; assert.equal(stored.offrecord.payTo.toLowerCase(), TO.toLowerCase()); assert.equal(await sent(), 0);
  });
  void it('R3: the owner’s laptop signs offline, our API and only our API refuses to send it, the payout is saved long before the half hour, and the refund is seen', async () => {
    const { signed, tipId } = await signedLine(); const { payTo, validUntil, lockKey, signature } = signed; assert.deepEqual(await w.api('claim', { chain: 56, tipId, payTo, validUntil, lockKey, signature }), { status: 409, body: { error: 'not_our_quote' } });
    const going = run({ yes: 'R3 5 USDT' }).r3(signed); going.catch(() => {}); await heard(/OPEN \/claim NOW/); assert.match(await heard(/Confirmed: our API saved/), /(2\d|30) min before NEAR/); assert.equal(await w.tokens(56, TO), REWARD); word = 'INCOMPLETE_DEPOSIT'; await heard(/INCOMPLETE_DEPOSIT/); await w.send(56, w.company, w.net(56).token, encodeFunctionData({ abi: TOKEN, functionName: 'mint', args: [KEY, LEFT] })); word = 'REFUNDED';
    assert.deepEqual(await going, { how: 'refunded', came: LEFT }); assert.equal(await sent(), 1); assert.deepEqual([stored.refund.asked, stored.refund.back, stored.refund.kept, stored.refund.word], ['6.00', '4.99', '0.01', 'REFUNDED']); await heard(/NEAR kept 0.01 USDT for the refund.*Try again/); assert.ok(!JSON.stringify([stored, said]).includes(six.quoteRequest.recipient), 'the Zcash address is never saved or printed');
  });
  void it('R3: if NEAR never says REFUNDED, it stops after three hours, changes nothing and sends nothing more', async () => {
    const { signed } = await signedLine(); word = 'INCOMPLETE_DEPOSIT'; const from = now(), going = run({ yes: 'R3 5 USDT', pause: () => w.later(300) }).r3(signed).catch((e: Error) => e.message); await heard(/Confirmed/); await w.send(56, w.company, w.net(56).token, encodeFunctionData({ abi: TOKEN, functionName: 'mint', args: [KEY, LEFT] }));
    assert.match(String(await going), /not REFUNDED after three hours. 4.99 USDT is at the code's address. No rule is changed and nothing more is sent. Ask the owner./); assert.ok(now() - from >= 3 * 3600); assert.equal(await sent(), 1); assert.equal(stored.refund, undefined);
  });
  void it('R3: refuses another person’s signature, another address, an old quote and an API that is not watching', async () => {
    const { signed, file } = await signedLine(), go = (s: Signed, o: Partial<Deps> = {}) => run({ yes: 'R3 5 USDT', ...o }).r3(s); assert.equal((await laptop(file, '000G-40R4-0M30-E209-185G-R38E-1WZZ')).exit, 1);
    await assert.rejects(go({ ...signed, payTo: '0x00000000000000000000000000000000000000aa' }), /another quote/); await assert.rejects(go({ ...signed, lockKey: `0x${'11'.repeat(32)}` }), /did not sign/); await assert.rejects(go(signed, { api: async () => ({ status: 200, body: { searched: now() - 1000 } }) }), /has not searched/);
    await assert.rejects(run().r3Quote(1, 'u1z57ahaac05kvtlckzr2ht20psahkazgwjzp5udgluwxcjkl8f8egqcmfkwvvttylj4a34epkcftutvw5xsqgndfrqhc4xvu5mcsmn4pt'), /belong to nobody/); await w.later(1200); await assert.rejects(go(signed), /too old/); assert.equal(await sent(), 0);
  });
});

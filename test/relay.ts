// The API: transactions leave in order, budgets hold, and it says as little as possible when it refuses.
import assert from 'node:assert/strict';
import { after, afterEach, before, beforeEach, describe, it } from 'node:test';
import { encodeFunctionData, getAddress, type Hex } from 'viem';
import { OFFRECORD } from '../src/abi.ts';
import { requestText } from '../src/api.ts';
import { makeStamp } from '../src/core/stamp.ts';
import { fromHex, toHex } from '../src/core/bytes.ts';
import { claimTypedData } from '../src/core/claim.ts';
import { NETWORKS } from '../src/settings.ts';
import { World } from '../testing/world.ts';

void describe('The API', () => {
  let w: World; before(async () => { w = await World.start(); }); after(() => w.stop());
  const now = () => Math.floor(Date.now() / 1000);

  void it('20 tips at once all land, with no transaction number or stamp used twice', async () => {
    const caseId = await w.openCase(97), tips = await Promise.all(Array.from({ length: 20 }, () => w.sealed(97, caseId))), got = await Promise.all(tips.map((t) => w.api('tip', t.body)));
    assert.deepEqual(got.map((r) => r.status), Array(20).fill(200)); const b = got.map((r) => r.body as { tipId: number; transaction: string }); assert.equal(new Set(b.map((x) => x.tipId)).size, 20);
    const sent = await Promise.all(b.map((x) => w.chains.get(97)!.request({ method: 'eth_getTransactionByHash', params: [x.transaction] }))); assert.equal(new Set(sent.map((t) => t.nonce)).size, 20); assert.equal(new Set(sent.map((t) => t.from)).size, 1); for (const t of tips) assert.ok((await w.status(97, t.code)).tipId);
  });
  void it('all 20 still land when the BNB Chain servers both refuse some of them', async () => {
    const caseId = await w.openCase(97), tips = await Promise.all(Array.from({ length: 20 }, () => w.sealed(97, caseId))); let n = 0; w.busy = (method) => method === 'eth_sendRawTransaction' && n++ % 5 < 2; // Two in a row, so that both servers refuse the same transaction.
    const got = await Promise.all(tips.map((t) => w.api('tip', t.body))); w.busy = undefined; assert.deepEqual(got.map((r) => r.status), Array(20).fill(200)); assert.equal((await w.status(97, tips[0]!.code)).case.tipCount, 20);
  });
  void it('a tip sent twice, one after the other or at the same moment, lands once', async () => {
    const caseId = await w.openCase(97), a = await w.sealed(97, caseId), b = await w.sealed(97, caseId); await w.api('tip', a.body); const again = await w.api('tip', a.body); assert.notEqual(again.status, 502); const both = await Promise.all([w.api('tip', b.body), w.api('tip', b.body)]); assert.ok(both.some((r) => r.status === 200));
    const [c] = [(await w.status(97, a.code)).case]; assert.equal(c.tipCount, 2);
  });
  void it('refuses a wrong stamp, a wrong size and a stamp made for another case', async () => {
    const one = await w.openCase(97), two = await w.openCase(97), t = await w.sealed(97, one), left = async () => ((await w.api('health', { chain: 97 })).body as { tipsLeft: number }).tipsLeft, was = await left();
    for (const change of [{ stamp: '0' }, { envelope: t.body.envelope.slice(0, -2) }, { stamp: makeStamp(two, t.body.claimKey, fromHex(t.body.envelope)) }, { caseId: two }, { claimKey: 'nonsense' }]) assert.equal((await w.api('tip', { ...t.body, ...change })).status, 400, JSON.stringify(change).slice(0, 60)); assert.equal(await left(), was); assert.equal((await w.status(97, t.code)).tipId, 0);
  });
  void it('gives the same plain answer for an unknown tip and a wrong signature, and refuses old requests', async () => {
    const caseId = await w.openCase(97), t = await w.sealed(97, caseId), other = await w.sealed(97, caseId), { tipId } = (await w.api('tip', t.body)).body as { tipId: number }; await w.approve(97, tipId); const time = now(), zec = 'u1nothing';
    const ask = async (who: typeof t, id: number, at = time) => w.api('payout', { chain: 97, tipId: id, time: at, zec: '-', signature: await who.keys.account.signMessage({ message: requestText('payout', 97, id, '-', at) }) });
    const wrong = await ask(other, tipId), unknown = await ask(t, 9999); assert.deepEqual(wrong, unknown); assert.equal((await ask(t, tipId, time - 400)).status, wrong.status); assert.equal((await ask(t, tipId)).status, 200); void zec;
  });
  void it('before a claim, a payout is "checking", never paid or failed', async () => { const caseId = await w.openCase(97), t = await w.sealed(97, caseId), { tipId } = (await w.api('tip', t.body)).body as { tipId: number }; await w.approve(97, tipId); const time = now(); assert.deepEqual((await w.api('payout', { chain: 97, tipId, time, zec: '-', signature: await t.keys.account.signMessage({ message: requestText('payout', 97, tipId, '-', time) }) })).body, { transaction: '', status: 'CHECKING', zec: '', zcash: '' }); });
  void it('stops at the daily limit and says so, and the practice line has its own', async () => {
    const s = w.shelves.get(97)!, day = [...s.all.keys()].find((k) => /tips/.test(k)); assert.ok(day, `no daily total in ${[...s.all.keys()].slice(0, 8)}`); const caseId = await w.openCase(97), t = await w.sealed(97, caseId), was = s.all.get(day!); s.all.set(day!, 1e6); const r = await w.api('tip', t.body); assert.equal(r.status, 429); assert.deepEqual(r.body, { error: 'resting' }); s.all.set(day!, was); assert.equal((await w.api('tip', t.body)).status, 200);
  });
  void it('keeps no tip, code, signature or Zcash address', () => { const all = JSON.stringify([...w.shelves.get(97)!.all]); assert.doesNotMatch(all, /u1[a-z0-9]{40}/); assert.doesNotMatch(all, /0x[0-9a-f]{128}/i); assert.doesNotMatch(all, /signature|envelope|address"/i); });
});

void describe('A payout that our API did not send', () => {
  const HOURS = 3 * 3600, NEAR_TO = '0x00000000000000000000000000000000000000d1', OTHER = '0x00000000000000000000000000000000000000d2'; let w: World; beforeEach(async () => { w = await World.start(Math.floor(Date.now() / 1000)); w.near.status = () => ({ status: 200, json: { status: 'REFUNDED', swapDetails: {} } }); }); afterEach(() => w.stop());
  const now = () => Math.floor(Date.now() / 1000);
  /** An approved tip, and a claim that its writer signed. */
  const signedClaim = async (payTo: Hex = NEAR_TO) => {
    const t = await w.sealed(56, await w.openCase(56)), { tipId } = (await w.api('tip', t.body)).body as { tipId: number }; await w.approve(56, tipId); const c = { tipId, payTo, validUntil: now() + 1200, lockKey: toHex(t.keys.lockKey) }, signature = await t.keys.account.signTypedData(claimTypedData(56, w.net(56).contract, c));
    const ask = async () => { const time = now(); return (await w.api('payout', { chain: 56, tipId, time, zec: '-', signature: await t.keys.account.signMessage({ message: requestText('payout', 56, tipId, '-', time) }) })).body as { transaction: string; payTo?: string; status: string }; };
    return { tipId, ask, claim: { chain: 56, ...c, signature }, straight: () => w.send(56, w.company, w.net(56).contract, encodeFunctionData({ abi: OFFRECORD, functionName: 'claim', args: [tipId, payTo, c.validUntil, c.lockKey, signature] })) };
  };
  const [official, publicNode] = NETWORKS[56].servers;

  void it('is found by someone who first asks three hours later, although no server can search that far back any more', async () => {
    const c = await signedClaim(), { transactionHash } = await c.straight(); await w.later(HOURS);
    for (const server of [official, publicNode]) assert.match(await w.chainAnswer(server, JSON.stringify({ id: 1, method: 'eth_getLogs', params: [{ address: w.net(56).contract, fromBlock: '0x0', toBlock: 'latest' }] })), /"error"/);
    assert.deepEqual(await c.ask(), { transaction: transactionHash, payTo: getAddress(NEAR_TO), status: 'REFUNDED', zec: '', zcash: '' }); assert.ok(now() - ((await w.api('health', { chain: 56 })).body as { searched: number }).searched < 60);
  });
  void it('is found even if the only server that searches events was refusing them for the first 50 minutes', async () => {
    w.refuses = (_, method) => method === 'eth_getLogs'; const c = await signedClaim(), { transactionHash } = await c.straight(); await w.later(3000); assert.equal((await c.ask()).status, 'CHECKING'); w.refuses = undefined; await w.later(HOURS); assert.equal((await c.ask()).transaction, transactionHash);
  });
  void it('stays "checking" if no server would search at all, and later payouts are found again', async () => {
    w.refuses = (_, method) => method === 'eth_getLogs'; const lost = await signedClaim(); await lost.straight(); await w.later(HOURS); w.refuses = undefined; assert.deepEqual(await lost.ask(), { transaction: '', status: 'CHECKING', zec: '', zcash: '' });
    const c = await signedClaim(), { transactionHash } = await c.straight(); await w.later(HOURS); assert.equal((await c.ask()).transaction, transactionHash);
  });
  void it('replaces our own transaction when someone’s copy of the claim was first', async () => {
    const c = await signedClaim(), { transactionHash: failed } = await w.send(56, w.company, w.net(56).token, '0x18160ddd'); w.shelves.get(56)!.all.set(`payout:${c.tipId}`, { payTo: NEAR_TO, transaction: failed, at: now() }); const { transactionHash } = await c.straight(); await w.later(HOURS); assert.equal((await c.ask()).transaction, transactionHash);
  });
  void it('believes a search only when the receipt shows the contract’s own event', async () => {
    const a = await signedClaim(), b = await signedClaim(OTHER), { transactionHash, logs } = await a.straight(), real = logs.find((l) => l.address.toLowerCase() === w.net(56).contract.toLowerCase())!, word = (n: number) => `0x${n.toString(16).padStart(64, '0')}` as Hex;
    w.behind = (_, q) => (q.method === 'eth_getLogs' ? [{ ...real, topics: [real.topics[0], real.topics[1], word(b.tipId)] }] : undefined); await w.later(600); assert.equal((await b.ask()).status, 'CHECKING'); w.behind = undefined; await w.later(HOURS); assert.equal((await b.ask()).status, 'CHECKING'); assert.equal((await a.ask()).transaction, transactionHash); // It went back for the block it could not confirm.
  });
  void it('still refuses to send a claim itself that pays an address our API did not get from NEAR for this tip', async () => { const c = await signedClaim(); assert.deepEqual(await w.api('claim', c.claim), { status: 409, body: { error: 'not_our_quote' } }); });
});

// The API: transactions leave in order, budgets hold, and it says as little as possible when it refuses.
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { requestText } from '../src/api.ts';
import { makeStamp } from '../src/core/stamp.ts';
import { fromHex } from '../src/core/bytes.ts';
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

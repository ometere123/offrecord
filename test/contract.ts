import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { network } from 'hardhat';
import { getAddress, parseEther, stringToHex, zeroAddress } from 'viem';
import { x25519 } from '@noble/curves/ed25519.js';
import { fromHex, toHex } from '../src/core/bytes.ts';
import { claimTypedData } from '../src/core/claim.ts';
import { keysFrom, newCode, readCode } from '../src/core/code.ts';
import { inboxMessage, inboxSecretFrom, open, seal, unlock } from '../src/core/envelope.ts';

const DAY = 86400, R = parseEther('5');
void describe('Offrecord', async () => {
  const { viem, networkHelpers } = await network.create(); const pub = await viem.getPublicClient();
  const [company, relay, thief, deposit, stranger] = await viem.getWalletClients(); const chainId = await pub.getChainId();
  const gasOf = async (h: `0x${string}`) => (await pub.getTransactionReceipt({ hash: h })).gasUsed;
  const g: Record<string, bigint> = {};
  async function setup(max = parseEther('100')) {
    const usdt = await viem.deployContract('MockUSDT'); const c = await viem.deployContract('Offrecord', [usdt.address, max]);
    await usdt.write.mint([company.account.address, parseEther('1000')]); await usdt.write.approve([c.address, 2n ** 256n - 1n]);
    const now = Number((await pub.getBlock()).timestamp); const sig = await company.signMessage({ message: inboxMessage(chainId, c.address) });
    assert.equal(sig, await company.signMessage({ message: inboxMessage(chainId, c.address) }));
    const inbox = inboxSecretFrom(fromHex(sig));
    const openCase = (reward = R, a = now + 7 * DAY, b = now + 14 * DAY, brief = 'Who took the customer list?\nWe want to know who copied it.') => c.write.openCase([reward, a, b, toHex(x25519.getPublicKey(inbox)), stringToHex(brief)]);
    return { usdt, c, now, inbox, openCase };
  }
  type S = Awaited<ReturnType<typeof setup>>;
  async function tip(s: S, caseId = 1, message = 'It was the night shift account.', locked = 'Ticket 4471 has the log.') {
    const code = newCode(); const k = keysFrom(readCode(code)); const lockHash = locked ? k.lockHash : (`0x${'0'.repeat(64)}` as const);
    const bound = { chainId, contract: s.c.address, caseId, claimKey: k.account.address, lockHash };
    const env = seal({ message, locked, lockKey: k.lockKey, inboxKey: x25519.getPublicKey(s.inbox), bound });
    const h = await s.c.write.postTip([caseId, k.account.address, lockHash, toHex(env)], { account: relay.account }); g.postTip = await gasOf(h);
    const id = await s.c.read.tipOfKey([k.account.address]);
    const sign = (o: { payTo?: `0x${string}`; validUntil?: number; tipId?: number; lockKey?: `0x${string}`; chain?: number; contract?: `0x${string}` } = {}) => k.account.signTypedData(claimTypedData(o.chain ?? chainId, o.contract ?? s.c.address, { tipId: o.tipId ?? id, payTo: o.payTo ?? deposit.account.address, validUntil: o.validUntil ?? s.now + 30 * DAY, lockKey: o.lockKey ?? toHex(k.lockKey) }));
    return { code, k, id, env, bound, sign, until: s.now + 30 * DAY, lock: toHex(k.lockKey) };
  }
  void it('whole story: lock, sealed tip, approve, claim from the code alone, locked part opens after payment', async () => {
    const s = await setup(); g.openCase = await gasOf(await s.openCase()); assert.equal(await s.usdt.read.balanceOf([s.c.address]), R);
    const t = await tip(s); const [ids, tips, envs] = await s.c.read.getTips([1, 0n, 20n]); assert.equal(ids.length, 1);
    const seen = open(fromHex(envs[0]), s.inbox, { chainId, contract: s.c.address, caseId: 1, claimKey: tips[0].claimKey, lockHash: tips[0].lockHash });
    assert.equal(seen.message, 'It was the night shift account.'); assert.throws(() => unlock(seen.lockedBox, fromHex(tips[0].lockKey)));
    g.approve = await gasOf(await s.c.write.approve([t.id]));
    const again = keysFrom(readCode(t.code)); const [id, , cs] = await s.c.read.statusOf([again.account.address]); assert.equal(id, t.id); assert.equal(cs.state, 2);
    g.claim = await gasOf(await s.c.write.claim([t.id, deposit.account.address, t.until, t.lock, await t.sign()], { account: relay.account }));
    assert.equal(await s.usdt.read.balanceOf([deposit.account.address]), R);
    const [, after] = await s.c.read.getTips([1, 0n, 20n]); assert.equal(unlock(seen.lockedBox, fromHex(after[0].lockKey)), 'Ticket 4471 has the log.');
    const [k, brief] = await s.c.read.getCase([1]); assert.equal(k.state, 3); assert.ok(brief.length > 2);
    console.log('RESULT gas', Object.entries(g).map(([a, b]) => `${a} ${b}`).join(', '));
  });
  void it('refuses every way to take or redirect the money', async () => {
    const s = await setup(); await s.openCase(); await s.openCase(); const t = await tip(s), other = await tip(s, 2); const C = s.c.write; const D = deposit.account.address;
    const err = (p: Promise<unknown>, name: string) => viem.assertions.revertWithCustomError(p as any, s.c as any, name);
    await err(C.claim([t.id, D, t.until, t.lock, await t.sign()]), 'NotApproved');
    await err(C.approve([t.id], { account: stranger.account }), 'NotCompany'); await err(C.approve([999]), 'NotCompany');
    await C.approve([t.id]); await err(C.approve([t.id]), 'NotOpen');
    await err(C.claim([other.id, D, t.until, other.lock, await other.sign()]), 'NotApproved');
    await err(C.claim([t.id, thief.account.address, t.until, t.lock, await t.sign()]), 'BadSignature');
    await err(C.claim([t.id, D, t.until + 1, t.lock, await t.sign()]), 'BadSignature');
    await err(C.claim([t.id, D, t.until, t.lock, await other.sign({ tipId: t.id, lockKey: t.lock })]), 'BadSignature');
    await err(C.claim([t.id, D, t.until, t.lock, await t.sign({ chain: 56 })]), 'BadSignature');
    await err(C.claim([t.id, D, t.until, t.lock, await t.sign({ contract: thief.account.address })]), 'BadSignature');
    await err(C.claim([t.id, D, t.until, t.lock, '0x']), 'BadSignature');
    await err(C.claim([t.id, D, t.until, other.lock, await t.sign({ lockKey: other.lock })]), 'WrongLockKey');
    for (const bad of [zeroAddress, s.c.address, s.usdt.address]) await err(C.claim([t.id, bad, t.until, t.lock, await t.sign({ payTo: bad })]), 'BadPayTo');
    await err(C.returnReward([1]), 'TooEarly');
    const soon = s.now + 100; const early = await t.sign({ validUntil: soon }); await networkHelpers.time.increase(200);
    await err(C.claim([t.id, D, soon, t.lock, early]), 'QuoteExpired');
    await C.claim([t.id, D, t.until, t.lock, await t.sign()], { account: stranger.account });
    await err(C.claim([t.id, D, t.until, t.lock, await t.sign()]), 'NotApproved'); await err(C.returnReward([1]), 'NotOpen');
    assert.equal(await s.usdt.read.balanceOf([s.c.address]), R);
  });
  void it('a claim that fails can show the locked part early, but the company still cannot back out', async () => {
    const s = await setup(); await s.openCase(); const t = await tip(s), rival = await tip(s); const C = s.c.write; const D = deposit.account.address; const err = (p: Promise<unknown>, name: string) => viem.assertions.revertWithCustomError(p as any, s.c as any, name);
    await C.approve([t.id]); const soon = s.now + 100; const late = await t.sign({ validUntil: soon }); await networkHelpers.time.increase(200); await err(C.claim([t.id, D, soon, t.lock, late], { account: relay.account }), 'QuoteExpired');
    // The key was in that failed claim, so the company can already open the box.
    const [, tips, envs] = await s.c.read.getTips([1, 0n, 20n]); const seen = open(fromHex(envs[0]), s.inbox, { chainId, contract: s.c.address, caseId: 1, claimKey: tips[0].claimKey, lockHash: tips[0].lockHash }); assert.equal(unlock(seen.lockedBox, fromHex(t.lock)), 'Ticket 4471 has the log.');
    // It cannot take the money back, choose someone else or approve again, for 90 days.
    for (const wait of [DAY, 44 * DAY, 44 * DAY]) { await networkHelpers.time.increase(wait); await err(C.returnReward([1]), 'TooEarly'); await err(C.approve([rival.id]), 'NotOpen'); }
    const until = Number((await pub.getBlock()).timestamp) + 1000; await C.claim([t.id, D, until, t.lock, await t.sign({ validUntil: until })], { account: stranger.account }); assert.equal(await s.usdt.read.balanceOf([D]), R);
  });
  void it('a copied tip under a thief key does not open, and a key works once', async () => {
    const s = await setup(); await s.openCase(); const t = await tip(s); const k2 = keysFrom(readCode(newCode()));
    await s.c.write.postTip([1, k2.account.address, t.bound.lockHash, toHex(t.env)], { account: thief.account });
    const [, tips, envs] = await s.c.read.getTips([1, 1n, 5n]); assert.throws(() => open(fromHex(envs[0]), s.inbox, { ...t.bound, claimKey: tips[0].claimKey }));
    await viem.assertions.revertWithCustomError(s.c.write.postTip([1, t.k.account.address, t.bound.lockHash, toHex(t.env)]), s.c as any, 'BadClaimKey');
  });
  void it('gives the reward back only when it should, and only to the company', async () => {
    const s = await setup(); await s.openCase(); await s.openCase(); const err = (p: Promise<unknown>, n: string) => viem.assertions.revertWithCustomError(p as any, s.c as any, n); const before = await s.usdt.read.balanceOf([company.account.address]);
    const t = await tip(s, 2); await s.c.write.approve([t.id]);
    await networkHelpers.time.increase(8 * DAY); await err(tip(s, 1), 'TipsClosed'); await err(s.c.write.returnReward([1]), 'TooEarly');
    await networkHelpers.time.increase(7 * DAY); await s.c.write.returnReward([1], { account: stranger.account }); assert.equal(await s.usdt.read.balanceOf([company.account.address]) - before, R);
    await err(s.c.write.returnReward([1]), 'NotOpen'); await err(s.c.write.returnReward([2]), 'TooEarly');
    await networkHelpers.time.increase(80 * DAY); await s.c.write.returnReward([2]); await err(s.c.write.claim([t.id, deposit.account.address, 2 ** 40 - 1, t.lock, await t.sign({ validUntil: 2 ** 40 - 1 })]), 'NotApproved');
    assert.equal(await s.usdt.read.balanceOf([s.c.address]), 0n);
  });
  void it('checks inputs', async () => {
    const s = await setup(); const err = (p: Promise<unknown>, n: string) => viem.assertions.revertWithCustomError(p as any, s.c as any, n);
    await err(s.openCase(0n), 'BadReward'); await err(s.openCase(parseEther('101')), 'BadReward'); await err(s.openCase(R, s.now - 1), 'BadDates'); await err(s.openCase(R, s.now + DAY, s.now + DAY), 'BadDates');
    await err(s.openCase(R, undefined, undefined, 'x'.repeat(2001)), 'BadBrief'); await err(s.openCase(R, undefined, undefined, ''), 'BadBrief'); await s.openCase();
    await err(s.c.write.postTip([1, stranger.account.address, `0x${'0'.repeat(64)}`, '0x01']), 'BadEnvelope'); await err(s.c.write.postTip([9, stranger.account.address, `0x${'0'.repeat(64)}`, '0x01']), 'NotOpen');
    void getAddress;
  });
  void it('money in always equals money owed, over random play', async () => {
    const s = await setup(); let owed = 0n, cases = 0; const tips: any[] = []; const refused: Record<string, number> = {}; let seed = 7; const rnd = (n: number) => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return Math.floor((seed / 2 ** 32) * n); };
    for (let i = 0; i < 400; i++) {
      const now = Number((await pub.getBlock()).timestamp); const a = rnd(6);
      try {
        if (a === 0 && cases < 25) { await s.openCase(BigInt(1 + rnd(9)) * 10n ** 18n, now + 1 + rnd(5 * DAY), now + 6 * DAY + rnd(DAY)); cases++; }
        else if (a === 1 && cases) tips.push(await tip({ ...s, now }, 1 + rnd(cases)));
        else if (a === 2 && tips.length) await s.c.write.approve([tips[rnd(tips.length)].id]);
        else if (a === 3 && tips.length) { const t = tips[rnd(tips.length)]; await s.c.write.claim([t.id, deposit.account.address, t.until, t.lock, await t.sign()]); }
        else if (a === 4 && cases) await s.c.write.returnReward([1 + rnd(cases)]);
        else await networkHelpers.time.increase(rnd(DAY) + 1);
      } catch (e: any) { /* refused moves are part of the game */ const m = String(e?.shortMessage ?? e?.message ?? e).match(/([A-Z][A-Za-z]+)\(\)/)?.[1] ?? String(e?.shortMessage ?? e?.message).slice(0, 90); refused[m] = (refused[m] ?? 0) + 1; }
      owed = 0n; const states: Record<number, number> = {}; for (let n = 1; n <= cases; n++) { const [c] = await s.c.read.getCase([n]); states[c.state] = (states[c.state] ?? 0) + 1; if (c.state === 1 || c.state === 2) owed += c.reward; }
      assert.equal(await s.usdt.read.balanceOf([s.c.address]), owed); if (i === 399) console.log('RESULT random play', cases, 'cases', tips.length, 'tips, states', JSON.stringify(states), 'refused', JSON.stringify(refused));
    }
  });
});

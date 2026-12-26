import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { encodeFunctionData, parseEther } from 'viem';
import { ask, OFFRECORD, read, TOKEN } from '../src/abi.ts';
import { fromHex, toHex } from '../src/core/bytes.ts';
import { claimTypedData } from '../src/core/claim.ts';
import { keysFrom, newCode, readCode } from '../src/core/code.ts';
import { makeStamp } from '../src/core/stamp.ts';
import { names, open } from '../testing/browsers.ts';
import { World } from '../testing/world.ts';

void describe('The company desk', () => {
  let w: World; before(async () => { w = await World.start(); await w.site(); }); after(() => w.stop());
  for (const name of names) void it(`${name}: a company opens a case, reads the tips, ignores a copied one, approves, and sees the locked part after the claim`, async () => {
    const b = await open(name, { width: 360 });
    try {
      await w.visit(b, '/desk', 56); await b.press('Connect Test Wallet'); await b.see('Make your inbox key.'); const on = w.net(56);
      await w.send(56, w.company, on.token, encodeFunctionData({ abi: TOKEN, functionName: 'mint', args: [w.company.address, parseEther('50')] })); await w.visit(b, '/desk', 56); await b.press('Connect Test Wallet'); await b.see('50.00');
      await b.press('Sign to open my inbox'); await b.fill('Title', 'Who altered the safety log?'); await b.fill('What you want to know', 'The log of 3 March was changed.\nTell us how you know.'); await b.press('Lock the reward and open the case'); await b.see('Your case is open, and the reward is locked.', 30_000);
      const caseId = read('caseCount', await w.chains.get(56)!.request({ method: 'eth_call', params: [{ to: on.contract, data: ask('caseCount', []) }, 'latest'] })); assert.equal(await w.tokens(56, on.contract) >= parseEther('5'), true);
      const t = await w.sealed(56, caseId, undefined, 'It was changed from the control room.', 'Camera 4, 21:14.'), sent = await w.api('tip', t.body), tipId = (sent.body as { tipId: number }).tipId; assert.equal(sent.status, 200);
      const thief = keysFrom(readCode(newCode())), copy = { ...t.body, claimKey: thief.account.address, stamp: makeStamp(caseId, thief.account.address, fromHex(t.body.envelope)) }; assert.equal((await w.api('tip', copy)).status, 200, 'the contract can’t tell a copy, so it is stored');
      await w.visit(b, '/desk', 56); await b.press('Connect Test Wallet'); await b.see('Sign to open your inbox, and the tips open here.'); await b.press('Sign to open my inbox'); await b.see('It was changed from the control room.'); await b.see('Ignored: altered or copied'); await b.see('The locked part is shut.');
      await b.press('Approve this tip'); await b.press('Yes, approve it'); await b.see('Its writer has 90 days to claim.', 30_000); assert.equal((await w.status(56, t.code)).case.state, 2);
      const until = Math.floor(Date.now() / 1000) + 1200, payTo = '0x00000000000000000000000000000000000000aa', lockKey = toHex(t.keys.lockKey), signature = await t.keys.account.signTypedData(claimTypedData(56, on.contract, { tipId, payTo, validUntil: until, lockKey })); assert.equal((await w.api('claim', { chain: 56, tipId, payTo, validUntil: until, lockKey, signature })).status, 409, 'our API only pays addresses that NEAR gave it'); await w.send(56, w.company, on.contract, encodeFunctionData({ abi: OFFRECORD, functionName: 'claim', args: [tipId, payTo, until, lockKey, signature] })); // Anyone may send a signed claim to the contract itself.
      await w.visit(b, '/desk', 56); await b.press('Connect Test Wallet'); await b.press('Sign to open my inbox'); await b.see('Opened when the tipster claimed'); await b.see('Camera 4, 21:14.'); await b.see('Rewards released');
      const hosts = new Set(w.direct.map((a) => new URL(a.url).origin)); for (const h of hosts) assert.ok(on.servers.includes(h), h);
      assert.equal(await b.run(() => document.documentElement.scrollWidth - innerWidth), 0);
    } finally { await b.close(); }
  });
});

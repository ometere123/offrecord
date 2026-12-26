import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { encodeFunctionData, parseEther } from 'viem';
import { ask, OFFRECORD, read, TOKEN } from '../src/abi.ts';
import { fromHex, toHex } from '../src/core/bytes.ts';
import { claimTypedData } from '../src/core/claim.ts';
import { keysFrom, newCode, readCode } from '../src/core/code.ts';
import { makeStamp } from '../src/core/stamp.ts';
import { names, open } from '../testing/browsers.ts';
import { World } from '../testing/world.ts';

void describe('The company desk', () => {
  // A clean world for each test, so that one browser never sees what the other did.
  let w: World; beforeEach(async () => { w = await World.start(); await w.site(); }); afterEach(() => w.stop());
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
  for (const name of names) for (const width of [360, 1280]) void it(`${name}, ${width} pixels: with no wallet, the sample can be followed by keyboard to the opened locked part, and nothing is sent or saved`, async () => {
    const b = await open(name, { width }), asked: string[] = [];
    try {
      await b.outside(async (a) => { asked.push(a.url); return { status: 500, body: '' }; }); await b.go(`${w.base}/desk`); await b.see('No browser wallet found.');
      const label = 'Sample data. Nothing here is on BNB Chain.', focused = () => b.run(() => document.activeElement?.textContent), seen = async () => assert.equal(await b.run((t: string) => { const p = [...document.querySelectorAll('.sample-bar p')].find((x) => x.textContent === t)!, r = p.getBoundingClientRect(), top = document.elementFromPoint(r.left + 5, r.top + 5); return r.top >= 0 && r.bottom <= innerHeight && top === p; }, label), true, 'the label is out of sight');
      // Every file the page has loaded, once it has finished: nothing is on its way, and nothing new came for a second. A browser may fetch the tab icon last, after the page itself.
      const loaded = async () => { let was = '', since = Date.now(); for (const end = since + 20_000; Date.now() < end; await new Promise((r) => setTimeout(r, 50))) { const now = (await b.run(() => [document.readyState, ...performance.getEntriesByType('resource').map((r) => r.name)])) as string[]; if (w.onTheWay || now[0] !== 'complete' || now.join() !== was) { was = now.join(); since = Date.now(); } else if (Date.now() - since > 1000) return now.slice(1); } return assert.fail('the page never finished loading'); };
      const to = async (words: string) => { for (let i = 0; i < 60; i++) { if ((await focused()) === words) return; await b.key('Tab'); } assert.fail(`the keyboard never reached "${words}"`); }, press = async (words: string) => { await to(words); await seen().catch((e) => { if (words !== 'Look around with sample data') throw e; }); await b.key('Enter'); };
      assert.equal(await b.run(() => getComputedStyle(document.getElementById('see-sample')!).backgroundColor), 'rgb(255, 198, 138)', 'it is the main button'); const before = await loaded();
      await press('Look around with sample data'); await b.see(label); assert.equal(await focused(), 'Who sold our customer list?'); assert.doesNotMatch(await b.text(), /No browser wallet found|Look it up/); assert.equal(await b.run(() => document.querySelectorAll('[data-sample]').length), 2);
      await press('Approve this tip'); assert.equal(await focused(), 'Yes, approve it'); await press('Yes, approve it'); await b.see('Approved, and the locked part is still shut.'); assert.doesNotMatch(await b.text(), /desk 14|list storage/);
      assert.equal(await focused(), 'Show what happens after the claim'); await press('Show what happens after the claim'); await b.see('Opened when the tipster claimed'); assert.match(String(await focused()), /^Opened when the tipster claimed/); await seen(); await b.see('The login belongs to desk 14.'); assert.doesNotMatch(await b.text(), /list storage/); assert.match(await b.text(), /You did not approve this tip/);
      for (const y of [0, 0.5, 1]) { await b.run((part: number) => { const s = document.querySelector('.sample')!.getBoundingClientRect(); scrollTo({ top: scrollY + s.top - 80 + part * Math.max(0, s.height - innerHeight + 100), behavior: 'instant' }); }, y); await seen(); }
      assert.equal(await b.run(() => document.documentElement.scrollWidth - innerWidth), 0); assert.deepEqual(await loaded(), before, 'the sample loaded something'); assert.deepEqual(asked, []);
      assert.deepEqual(await b.run(async () => [localStorage.length, sessionStorage.length, document.cookie, location.search + location.hash]), [0, 0, '', '']);
      await b.press('Leave sample'); await b.see('No browser wallet found.'); assert.equal(await focused(), 'Look around with sample data'); assert.doesNotMatch(await b.text(), /Sample data\. Nothing/);
    } finally { await b.close(); }
  });
});

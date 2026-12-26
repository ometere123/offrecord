// The claim page on the mainnet side, against NEAR's real signature. The two quotes are genuine and were never paid, so every clock in these tests shows the moment they were made.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { beforeEach, describe, it } from 'node:test';
import { encodeFunctionData, parseEther, type Hex } from 'viem';
import { TOKEN } from '../src/abi.ts';
import { requestText } from '../src/api.ts';
import { toHex } from '../src/core/bytes.ts';
import { claimTypedData } from '../src/core/claim.ts';
import { COMPARE_ZEC, PRACTICE_ZEC } from '../src/settings.ts';
import { names, open, type Browser } from '../testing/browsers.ts';
import { World } from '../testing/world.ts';

const saved = JSON.parse(readFileSync('testing/near-quotes.json', 'utf8')) as { at: number; code: string; quotes: any[]; ordinary: Hex }, [first, second] = saved.quotes, REWARD = parseEther('5');
const TERMS = 'I’m not in a restricted country or on a sanctions list. I understand payments can’t be reversed.', ZEC = 'A brand new private Zcash address (starts with u1).';

for (const name of names) void describe(`Claim, ${name}`, () => {
  let w: World, b: Browser, words: Record<string, string>, tipId = 0; const claims = () => w.asked.filter((a) => a.url.endsWith('/v1/claim')).length;
  // Each test gets its own world, because the saved quotes belong to one code, and the contract takes a code once.
  beforeEach(async () => {
    w = await World.start(saved.at + 20); await w.site(); words = { [first.quote.depositAddress]: 'PENDING_DEPOSIT', [second.quote.depositAddress]: 'PENDING_DEPOSIT', [saved.ordinary]: 'PENDING_DEPOSIT' };
    const secret = new Set([first.quote.depositAddress, second.quote.depositAddress]);
    w.near = { quote: (q) => ({ status: 201, json: q.recipient === first.quoteRequest.recipient ? first : q.recipient === second.quoteRequest.recipient ? second : { quote: { depositAddress: saved.ordinary } } }), status: (a, key) => (words[a] && (key || !secret.has(a)) ? { status: 200, json: { status: words[a], swapDetails: words[a] === 'SUCCESS' ? { amountOutFormatted: first.quote.amountOutFormatted, destinationChainTxHashes: [{ hash: 'ab'.repeat(32) }] } : {} } } : { status: 404, json: { message: 'Deposit address not found' } }) };
    const caseId = await w.openCase(56), t = await w.sealed(56, caseId, saved.code); tipId = ((await w.api('tip', t.body)).body as { tipId: number }).tipId; await w.approve(56, tipId); b = await open(name, { width: 360 });
  });
  const done = async () => { await b.close(); await w.stop(); };
  const enter = async () => { await w.visit(b, '/claim'); await b.press('Open a private line'); await b.fill('Enter your callback code', saved.code); await b.see('Private line open.'); await b.press('Check my code'); };
  const quoted = async (zec = first.quoteRequest.recipient) => { await b.fill(ZEC, ''); await b.fill(ZEC, zec); await b.press('Get a quote'); };

  void it('pays once on a double click, says "Swapped" only with proof, and finds it all again after a reload', async () => {
    try {
      await enter(); await b.see('You’re approved: 5.00 USDT.'); await quoted(); await b.see(`You receive about ${first.quote.amountOutFormatted} ZEC.`); for (const t of ['NEAR signed this quote.', 'It pays your address.', 'Refunds come only to your code.', 'NEAR’s public page can’t find it.']) await b.see(t);
      await b.tick(TERMS); await b.run(() => { const p = [...document.querySelectorAll('button')].find((x) => x.textContent === 'Get paid')!; p.click(); p.click(); return true; });
      await b.see('Released by the contract', 30_000); await b.see('Swapping'); assert.equal(claims(), 1); assert.equal(await w.tokens(56, first.quote.depositAddress), REWARD); assert.doesNotMatch(await b.text(), /Swapped/);
      await enter(); await b.see('Released by the contract'); await b.see('Swapping'); assert.equal(claims(), 1, 'a reload must not send a second claim');
      words[first.quote.depositAddress] = 'SUCCESS'; await b.see('Swapped', 15_000); await b.see('Only your wallet can tell.'); await b.press('I can see it in my wallet'); await b.see('Done. You can close this page. Nothing was saved here.');
    } finally { await done(); }
  });

  void it('stops when our own server changes the ZEC address, the refund address, the amount or the address to pay', async () => {
    try {
      await enter(); await b.see('You’re approved: 5.00 USDT.'); const honest = w.near.quote;
      const lies: [string, (q: any) => void, RegExp][] = [['another ZEC address', (q) => { q.quoteRequest.recipient = second.quoteRequest.recipient; }, /NEAR did not sign this quote/], ['another refund address', (q) => { q.quoteRequest.refundTo = '0x00000000000000000000000000000000000000aa'; }, /NEAR did not sign/], ['another amount', (q) => { q.quoteRequest.amount = '1'; }, /NEAR did not sign/], ['another address to pay', (q) => { q.quote.depositAddress = '0x00000000000000000000000000000000000000aa'; }, /NEAR did not sign/]];
      for (const [, change, says] of lies) { w.near.quote = (q) => { const a = honest(q), j = structuredClone(a.json) as any; if (j.quoteRequest) change(j); return { status: a.status, json: j }; }; await quoted(); await b.see('We stopped.'); assert.match(await b.text(), says); assert.doesNotMatch(await b.text(), /Get paid/); }
      w.shelves.get(56)!.all.delete(`quotes:${tipId}`); w.near.quote = () => ({ status: 201, json: second }); await quoted(); await b.see('This quote pays another Zcash address.'); assert.equal(claims(), 0); // Genuinely signed, but for someone else.
    } finally { await done(); }
  });

  void it('stops when NEAR’s public page can find the payout, and asks when it finds neither', async () => {
    try {
      await enter(); await b.see('You’re approved: 5.00 USDT.'); const honest = w.near.status; w.near.status = (a) => honest(a, true); await quoted(); await b.see('NEAR’s public page can find this payout, so it would not be private.'); assert.doesNotMatch(await b.text(), /Get paid/);
      w.near.status = () => ({ status: 404, json: { message: 'not found' } }); await quoted(); await b.see('We couldn’t confirm the private route.'); assert.doesNotMatch(await b.text(), /Get paid/); w.near.status = honest; await b.press('Wait and try again'); await b.see('NEAR’s public page can’t find it.'); await b.see('Get paid');
      w.near.status = () => ({ status: 500, json: {} }); await quoted(); await b.see('We couldn’t confirm the private route.'); await b.press('Continue'); await b.see('Get paid'); assert.equal(claims(), 0);
    } finally { await done(); }
  });

  void it('says "Still checking" until there is a real answer, and never sends a second claim', async () => {
    try {
      await enter(); await b.see('You’re approved: 5.00 USDT.'); await quoted(); await b.see('Get paid'); await b.tick(TERMS);
      let quiet = true; const [ahead] = w.net(56).servers; // The claim lands, but its answer is lost. Our server then knows nothing, and the first BNB Chain server is behind.
      w.meddle = async (a) => { if (a.url.endsWith('/v1/claim')) { await w.api('claim', JSON.parse(a.init.body!)); return { status: 502, body: '{"error":"unavailable"}' }; } if (quiet && a.url.endsWith('/v1/payout')) return { status: 200, body: '{"transaction":"","status":"CHECKING","zec":"","zcash":""}' }; if (a.url.startsWith(ahead) && a.init.body!.includes('eth_getTransactionReceipt')) return { status: 200, body: '{"jsonrpc":"2.0","id":1,"result":null}' }; return undefined; };
      await b.press('Get paid'); await b.see('Still checking', 30_000); await new Promise((r) => setTimeout(r, 4000)); const t = await b.text(); assert.match(t, /This says nothing about whether it was paid/); assert.doesNotMatch(t, /Released by the contract|failed|did not arrive|Swapp/);
      quiet = false; await b.see('Released by the contract', 15_000); await b.see('Swapping'); assert.equal(claims(), 1);
    } finally { await done(); }
  });

  void it('sends refunded USDT to a new address, with the code alone', async () => {
    try {
      await enter(); await b.see('You’re approved: 5.00 USDT.'); await quoted(); await b.see('Get paid'); await b.tick(TERMS); await b.press('Get paid'); await b.see('Swapping', 30_000);
      // NEAR says "refunded", but the money is not back yet. Then it is.
      const on = w.net(56), key = (await w.status(56, saved.code)).tip.claimKey; words[first.quote.depositAddress] = 'REFUNDED'; await enter(); await b.see('Still checking'); assert.doesNotMatch(await b.text(), /didn’t go through/);
      await w.send(56, w.company, on.token, encodeFunctionData({ abi: TOKEN, functionName: 'mint', args: [key, REWARD] })); await enter(); await b.see('The swap didn’t go through.'); await b.see('Your USDT is safe with your code.'); await b.press('Try again');
      await quoted(second.quoteRequest.recipient); await b.see('Get paid'); await b.tick(TERMS); await b.press('Get paid'); for (let i = 0; i < 100 && (await w.tokens(56, second.quote.depositAddress)) !== REWARD; i++) await new Promise((r) => setTimeout(r, 200));
      assert.equal(await w.tokens(56, second.quote.depositAddress), REWARD); assert.equal(await w.tokens(56, key), 0n); words[second.quote.depositAddress] = 'SUCCESS'; await b.see('Swapped', 30_000); assert.equal(claims(), 1); assert.equal(w.asked.filter((a) => a.url.endsWith('/v1/gas')).length, 1);
    } finally { await done(); }
  });

  void it('never lets real money go to the two addresses that nobody owns', async () => {
    try {
      const { keys } = await w.sealed(56, 1, saved.code), time = saved.at + 25, on = w.net(56);
      for (const zec of [PRACTICE_ZEC, COMPARE_ZEC]) { const r = await w.api('quote', { chain: 56, tipId, time, zec, signature: await keys.account.signMessage({ message: requestText('quote', 56, tipId, zec, time) }) }); assert.deepEqual(r, { status: 400, body: { error: 'bad_address' } }); }
      await enter(); await b.see('You’re approved: 5.00 USDT.'); for (const zec of [PRACTICE_ZEC, COMPARE_ZEC, ` ${PRACTICE_ZEC.toUpperCase()} `]) { await b.fill(ZEC, zec); await b.see('Nobody owns this address.'); assert.equal(await b.run(() => [...document.querySelectorAll('button')].find((x) => x.textContent === 'Get a quote')!.disabled), true); }
      // The comparison quote would pay one of them. Even a claim that the tipster really signed is refused if it pays that quote, or any address we never quoted.
      await quoted(); await b.see('Get paid'); const validUntil = saved.at + 1200, lockKey = toHex(keys.lockKey); for (const payTo of [saved.ordinary, '0x00000000000000000000000000000000000000aa'] as Hex[]) assert.deepEqual(await w.api('claim', { chain: 56, tipId, payTo, validUntil, lockKey, signature: await keys.account.signTypedData(claimTypedData(56, on.contract, { tipId, payTo, validUntil, lockKey })) }), { status: 409, body: { error: 'not_our_quote' } });
      assert.equal(await w.tokens(56, on.contract), REWARD); assert.equal((await w.status(56, saved.code)).case.state, 2);
    } finally { await done(); }
  });

  void it('says "Unclear" when a server is old, on the wrong network, or gives another answer', async () => {
    try {
      const [one] = w.net(56).servers; const change = (f: (list: any[]) => void) => { w.meddle = async (a) => { if (!a.url.startsWith(one)) return undefined; const list = JSON.parse(await w.chainAnswer(new URL(a.url).origin, a.init.body!)); f(list); return { status: 200, body: JSON.stringify(list) }; }; };
      const both = w.meddle; change((l) => { l[0].result = '0x1'; }); w.meddle = ((m) => async (a: any) => (new URL(a.url).origin === w.net(56).servers[1] ? { status: 500, body: '' } : m(a)))(w.meddle!); await enter(); await b.see('Unclear', 30_000); await b.see('another network answered'); assert.doesNotMatch(await b.text(), /approved:/);
      change((l) => { l[2].result = l[2].result.replace(/02(?=0{64}|$)/, '01'); l[3].result = `0x${'0'.repeat(63)}7`; }); await enter(); await b.see('the two servers disagree', 30_000); assert.doesNotMatch(await b.text(), /approved:/); w.meddle = both;
    } finally { await done(); }
  });
});

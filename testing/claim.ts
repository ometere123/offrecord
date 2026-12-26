// The claim page on the mainnet side, against NEAR's real signature. The quotes are genuine and were never paid, so every clock in these tests shows the moment they were made.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { beforeEach, describe, it } from 'node:test';
import { encodeAbiParameters, encodeFunctionData, parseEther, type Hex } from 'viem';
import { OFFRECORD, TOKEN } from '../src/abi.ts';
import { requestText } from '../src/api.ts';
import { toHex } from '../src/core/bytes.ts';
import { claimTypedData } from '../src/core/claim.ts';
import { COMPARE_ZEC, PRACTICE_ZEC } from '../src/settings.ts';
import { open, type Browser } from '../testing/browsers.ts';
import { World } from '../testing/world.ts';

const saved = JSON.parse(readFileSync('testing/near-quotes.json', 'utf8')) as { at: number; code: string; quotes: any[]; ordinary: Hex }, [first, second, afterOne, dusty, afterTwo, six] = saved.quotes, REWARD = parseEther('5');
// What is left after each refund, from the fee in NEAR's own quotes.
const LEFT = REWARD - BigInt(first.quote.refundFee), LEFT_TWICE = LEFT - BigInt(afterOne.quote.refundFee), DUST = BigInt(dusty.quote.amountIn) - LEFT, word = (n: bigint) => encodeAbiParameters([{ type: 'uint256' }], [n]);
const TERMS = 'I’m not in a restricted country or on a sanctions list. I understand payments can’t be reversed.', ZEC = 'A brand new private Zcash address (starts with u1).';

/** The same tests for each browser. Each browser has its own file in test/, so the two run side by side. */
export const claimTests = (name: string) => void describe(`Claim, ${name}`, () => {
  let w: World, b: Browser, words: Record<string, string>, asked: string[], tipId = 0; const claims = () => w.asked.filter((a) => a.url.endsWith('/v1/claim')).length;
  // Each test gets its own world, because the saved quotes belong to one code, and the contract takes a code once.
  const begin = async (at = saved.at + 20) => {
    w = await World.start(at); await w.site(); words = Object.fromEntries([...saved.quotes.map((q) => q.quote.depositAddress), saved.ordinary].map((a) => [a, 'PENDING_DEPOSIT'])); asked = [];
    const secret = new Set(saved.quotes.map((q) => q.quote.depositAddress));
    // NEAR answers only what it really signed: this address with exactly this amount.
    w.near = { quote: (q) => { if (!q.confidentiality) return { status: 201, json: { quote: { depositAddress: saved.ordinary } } }; asked.push(q.amount); const json = saved.quotes.find((x) => x.quoteRequest.recipient === q.recipient && x.quoteRequest.amount === q.amount); return json ? { status: 201, json } : { status: 400, json: { message: 'no saved quote for that' } }; }, status: (a, key) => (words[a] && (key || !secret.has(a)) ? { status: 200, json: { status: words[a], swapDetails: words[a] === 'SUCCESS' ? { amountOutFormatted: first.quote.amountOutFormatted, destinationChainTxHashes: [{ hash: 'ab'.repeat(32) }] } : {} } } : { status: 404, json: { message: 'Deposit address not found' } }) };
    const caseId = await w.openCase(56), t = await w.sealed(56, caseId, saved.code); tipId = ((await w.api('tip', t.body)).body as { tipId: number }).tipId; await w.approve(56, tipId); b = await open(name, { width: 360 });
  };
  beforeEach(() => begin());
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
      w.shelves.get(56)!.all.delete(`quotes:${tipId}`); w.near.quote = () => ({ status: 201, json: second }); await quoted(); await b.see('This quote pays another Zcash address.'); // Genuinely signed, but for someone else.
      w.shelves.get(56)!.all.delete(`quotes:${tipId}`); w.near.quote = () => ({ status: 201, json: six }); await quoted(); await b.see('This quote is for another amount.'); assert.doesNotMatch(await b.text(), /Get paid/); assert.equal(claims(), 0); // The 6 USDT quote of run R3, for this very address and code.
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

  // ---------- refunds ----------
  const to = (q: any) => q.quote.depositAddress as Hex, key = () => first.quoteRequest.refundTo as Hex, send = (amount: bigint) => { const on = w.net(56); return w.send(56, w.company, on.token, encodeFunctionData({ abi: TOKEN, functionName: 'mint', args: [key(), amount] })); };
  const holds = async (who: Hex, amount: bigint) => { for (let i = 0; i < 150 && (await w.tokens(56, who)) !== amount; i++) await new Promise((r) => setTimeout(r, 200)); assert.equal(await w.tokens(56, who), amount); };
  const agree = async () => { await b.see('Get paid'); await b.tick(TERMS); await b.press('Get paid'); }, ZEC2 = second.quoteRequest.recipient as string, ZEC1 = first.quoteRequest.recipient as string;
  /** Up to the moment NEAR says "refunded". Its money, all but the fee, comes back when the test sends it. */
  const refunded = async () => { await enter(); await b.see('You’re approved: 5.00 USDT.'); await quoted(); await agree(); await b.see('Swapping', 30_000); assert.deepEqual(asked, [String(REWARD)], 'the first quote is for the whole reward'); words[to(first)] = 'REFUNDED'; };
  const balanceAsked = (q: { method: string; params?: unknown[] }) => q.method === 'eth_call' && (q.params![0] as { to: string }).to.toLowerCase() === w.net(56).token.toLowerCase();
  /** Straight to our API, without the page. */
  const ask = async (action: 'quote' | 'gas', zec = '') => { const { keys } = await w.sealed(56, 1, saved.code), time = saved.at + 40; return w.api(action, { chain: 56, tipId, time, ...(zec ? { zec } : {}), signature: await keys.account.signMessage({ message: requestText(action, 56, tipId, zec, time) }) }); };
  const waits = async (ms = 4000) => { await b.see('NEAR says it sent your USDT back.', 30_000); await new Promise((r) => setTimeout(r, ms)); const t = await b.text(); assert.match(t, /Still checking/); assert.doesNotMatch(t, /didn’t go through|Try again/); };

  void it('a refund comes back a little smaller: it says what NEAR kept, and swaps exactly what is there, with the code alone', async () => {
    try {
      await refunded(); await enter(); await waits(0); await send(LEFT); await enter(); await b.see('The swap didn’t go through.'); await b.see('Your USDT is safe with your code. 4.99 USDT is at your code’s address. NEAR kept 0.01 USDT for the refund.');
      await b.press('Try again'); await b.see('The new quote is for the 4.99 USDT that came back.'); await quoted(ZEC2); await agree(); await holds(to(afterOne), LEFT); assert.equal(await w.tokens(56, key()), 0n); assert.deepEqual(asked, [REWARD, LEFT].map(String));
      words[to(afterOne)] = 'SUCCESS'; await b.see('Swapped', 30_000); assert.equal(claims(), 1); assert.equal(w.asked.filter((a) => a.url.endsWith('/v1/gas')).length, 1);
    } finally { await done(); }
  });
  void it('dust from a stranger is never taken for a refund, by the page or by our server', async () => {
    try {
      await refunded(); await send((REWARD * 94n) / 100n); await enter(); await waits(); // Even 94% of the reward is not the refund.
      assert.deepEqual(await ask('quote', ZEC2), { status: 409, body: { error: 'not_refunded' } }); assert.deepEqual(await ask('gas'), { status: 409, body: { error: 'not_refunded' } }); assert.equal(asked.length, 1);
    } finally { await done(); }
  });
  void it('dust on top of a refund: the quote is for exactly what is there, and never for more than the reward', async () => {
    try {
      await refunded(); await send(LEFT); await send(DUST); await enter(); await b.see('The swap didn’t go through.'); await b.press('Try again'); await quoted(ZEC2); await b.see('Get paid'); assert.equal(asked.at(-1), String(LEFT + DUST));
      await send(DUST); await b.tick(TERMS); await b.press('Get paid'); await holds(to(dusty), LEFT + DUST); assert.equal(await w.tokens(56, key()), DUST, 'dust that came after the quote stays behind');
      words[to(dusty)] = 'REFUNDED'; await send(REWARD); await enter(); await b.see('The swap didn’t go through.'); await b.see('5.00 USDT is at your code’s address.'); assert.doesNotMatch(await b.text(), /NEAR kept/); await b.press('Try again'); await quoted(ZEC2); await agree(); assert.equal(asked.at(-1), String(REWARD)); await holds(to(second), REWARD); assert.equal(await w.tokens(56, key()), DUST);
    } finally { await done(); }
  });
  void it('stops when our server asks NEAR for another amount than the page sees, or when less is there than the quote needs', async () => {
    try {
      await refunded(); await send(LEFT); await enter(); await b.see('The swap didn’t go through.'); await b.press('Try again');
      for (const other of [second, dusty]) { w.meddle = (a) => (a.url.endsWith('/v1/quote') ? { status: 200, body: JSON.stringify({ route: 'private', quote: other, ordinary: saved.ordinary }) } : undefined); await quoted(ZEC2); await b.see('We stopped. This quote is for another amount. Nothing was signed or sent.'); assert.doesNotMatch(await b.text(), /Get paid/); await b.fill(ZEC, ''); }
      w.meddle = undefined; await quoted(ZEC2); await b.see('Get paid'); await b.tick(TERMS); w.behind = (_, q) => (balanceAsked(q) ? word(LEFT - 1n) : undefined); await b.press('Get paid'); await b.see('Less USDT is at your code’s address than this quote is for, so we stopped. Nothing was sent.');
      w.behind = undefined; assert.equal(await w.tokens(56, key()), LEFT); assert.equal(w.asked.filter((a) => a.init.body?.includes('eth_sendRawTransaction') || a.url.endsWith('/v1/gas')).length, 0);
    } finally { await done(); }
  });
  void it('one BNB Chain server behind: it waits for both, before the quote, before sending and after sending', async () => {
    try {
      const [, late] = w.net(56).servers; await refunded(); w.behind = (server, q) => (server === late && balanceAsked(q) ? word(0n) : undefined); await send(LEFT); await waits(); assert.deepEqual(await ask('quote', ZEC2), { status: 409, body: { error: 'not_refunded' } }); // One shows it, the other does not.
      await enter(); await b.see('Unclear', 30_000); assert.doesNotMatch(await b.text(), /didn’t go through|Try again with/); w.behind = undefined; await enter(); await b.see('The swap didn’t go through.', 30_000); await b.press('Try again'); w.behind = (server, q) => (server === late && balanceAsked(q) ? word(0n) : undefined); await quoted(ZEC2); await b.see('Both BNB Chain servers have to show your refund first, and they don’t yet.'); assert.equal(asked.length, 1);
      w.behind = undefined; await quoted(ZEC2); await b.see('Get paid'); await b.tick(TERMS); w.behind = (server, q) => (server === late && balanceAsked(q) ? word(0n) : undefined); await b.press('Get paid'); await b.see('Both BNB Chain servers have to show your refund first, and they don’t yet.'); assert.equal(await w.tokens(56, key()), LEFT);
      // Sent, but for a while both servers still show the old balance. That must not look like another refund.
      w.behind = (_, q) => (balanceAsked(q) ? word(LEFT) : undefined); await b.press('Get paid'); await holds(to(afterOne), LEFT); await new Promise((r) => setTimeout(r, 4000)); assert.doesNotMatch(await b.text(), /didn’t go through/); w.behind = undefined; await b.see('Swapping', 30_000); assert.doesNotMatch(await b.text(), /didn’t go through/);
    } finally { await done(); }
  });
  void it('two refunds in a row: the second is swapped again too, and the page adds up what NEAR kept', async () => {
    try {
      await refunded(); await send(LEFT); await enter(); await b.see('The swap didn’t go through.'); await b.press('Try again'); await quoted(ZEC2); await agree(); await holds(to(afterOne), LEFT);
      // Refunded again. The money left for gas is gone too, so our server has to help a second time.
      words[to(afterOne)] = 'REFUNDED'; await enter(); await waits(0); await send(LEFT_TWICE); await w.chains.get(56)!.request({ method: 'hardhat_setBalance', params: [key(), '0x1'] }); await enter(); await b.see('4.98 USDT is at your code’s address. NEAR kept 0.02 USDT for the refunds.');
      await b.press('Try again'); await quoted(ZEC1); await agree(); await holds(to(afterTwo), LEFT_TWICE); assert.equal(await w.tokens(56, key()), 0n); assert.deepEqual(asked, [REWARD, LEFT, LEFT_TWICE].map(String)); words[to(afterTwo)] = 'SUCCESS'; await b.see('Swapped', 30_000); assert.equal(claims(), 1); assert.equal(w.asked.filter((a) => a.url.endsWith('/v1/gas')).length, 2);
    } finally { await done(); }
  });

  void it('a claim sent outside our API, and /claim first opened three hours later: it finds the payout, shows the refund and swaps it again', async () => {
    await done(); const HOURS = 3 * 3600; await begin(saved.at + 20 - HOURS); // Now the saved quotes are fresh at the end of the three hours.
    try {
      const { keys } = await w.sealed(56, 1, saved.code), on = w.net(56), c = { tipId, payTo: to(first), validUntil: Math.floor(Date.now() / 1000) + 1200, lockKey: toHex(keys.lockKey) }, signature = await keys.account.signTypedData(claimTypedData(56, on.contract, c));
      const { transactionHash } = await w.send(56, w.company, on.contract, encodeFunctionData({ abi: OFFRECORD, functionName: 'claim', args: [tipId, c.payTo, c.validUntil, c.lockKey, signature] })); assert.equal(await w.tokens(56, to(first)), REWARD);
      words[to(first)] = 'INCOMPLETE_DEPOSIT'; await w.later(HOURS / 2); await send(LEFT); await w.later(HOURS / 2); assert.equal(w.asked.length, 0, 'nobody has opened /claim yet');
      // As long as NEAR has not said "refunded", the page offers nothing, even with the money back.
      await enter(); await b.see('Released by the contract', 30_000); await b.see('Unclear'); assert.ok(await b.run((h: string) => !!document.querySelector(`a[href$="${h}"]`), transactionHash)); assert.doesNotMatch(await b.text(), /didn’t go through|Try again/); assert.equal((await ask('quote', ZEC2)).status, 404);
      words[to(first)] = 'REFUNDED'; await b.see('The swap didn’t go through.', 30_000); await b.see('4.99 USDT is at your code’s address. NEAR kept 0.01 USDT for the refund.');
      await b.press('Try again'); await quoted(ZEC2); await agree(); await holds(to(afterOne), LEFT); assert.equal(await w.tokens(56, key()), 0n); words[to(afterOne)] = 'SUCCESS'; await b.see('Swapped', 30_000); assert.equal(claims(), 0); assert.deepEqual(asked, [String(LEFT)]);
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

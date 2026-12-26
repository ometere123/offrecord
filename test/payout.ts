import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ed25519 } from '@noble/curves/ed25519.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { verifyQuoteSignature } from '@defuse-protocol/one-click-sdk-typescript';
import { utf8ToBytes } from '../src/core/bytes.ts';
import { base58, checkQuote, signatureOk, signedText, USDT_BSC, ZEC } from '../src/core/quote.ts';
import { checkZcashAddress, f4, hrpExpand, polymod } from '../src/core/zaddr.ts';

const CS = 'qpzry9x8gf2tvdw0s3jn54khce6mua7l';
function make(kinds: number[]): string {
  const body: number[] = []; for (const k of kinds) { const len = k < 2 ? 20 : 43; body.push(k, len, ...sha256(utf8ToBytes('r' + k)).slice(0, 20), ...sha256(utf8ToBytes('q' + k)).slice(0, len - 20)); }
  const pad = new Uint8Array(16); pad[0] = 0x75; const m = f4(Uint8Array.from([...body, ...pad]), false);
  const words: number[] = []; let acc = 0, bits = 0; for (const b of m) { acc = ((acc << 8) | b) & 0xffff; bits += 8; while (bits >= 5) { bits -= 5; words.push((acc >> bits) & 31); } } if (bits) words.push((acc << (5 - bits)) & 31);
  const p = polymod([...hrpExpand('u'), ...words, 0, 0, 0, 0, 0, 0]) ^ 0x2bc830a3; return 'u1' + [...words, ...[0, 1, 2, 3, 4, 5].map((i) => (p >>> (5 * (5 - i))) & 31)].map((x) => CS[x]).join('');
}
void describe('Zcash address', () => {
  void it('takes private addresses and explains every refusal', () => {
    assert.ok(checkZcashAddress(make([3])).ok); assert.ok(checkZcashAddress(' ' + make([2, 3]).toUpperCase() + '\n').ok);
    for (const [a, why] of [[make([0, 3]), 'public part'], [make([1, 2, 3]), 'public part'], [make([2]), 'Orchard'], ['t1YG266MnLUyGqm7rT9RX1e8anEpQDajLpN', 'public Zcash'], ['zs1abc', 'older'], ['utest1abc', 'test address'], ['', 'Paste'], ['0x12', 'u1'], [make([3]).slice(0, -1) + 'q', 'typing']] as const) { const r = checkZcashAddress(a); assert.ok(!r.ok && r.why.includes(why), `${why}: ${JSON.stringify(r)}`); }
  });
});
void describe('NEAR quote', () => {
  const sk = sha256(utf8ToBytes('test 1click')), pk = base58(ed25519.getPublicKey(sk)); const now = Date.parse('2026-12-28T10:00:00Z') / 1000; const u1 = make([3]);
  const want = { reward: 5n * 10n ** 18n, recipient: u1, refundTo: '0xAa66160f52F236f5f8184c49805F1264002871Ff', now };
  const sign = (r: any) => ({ ...r, signature: 'ed25519:' + base58(ed25519.sign(utf8ToBytes(base58(sha256(utf8ToBytes(signedText(r))))), sk)) });
  const good = () => ({ timestamp: '2026-12-28T09:59:58.000Z', quoteRequest: { dry: false, swapType: 'EXACT_INPUT', slippageTolerance: 200, originAsset: USDT_BSC, depositType: 'ORIGIN_CHAIN', destinationAsset: ZEC, amount: '5000000000000000000', refundTo: want.refundTo.toLowerCase(), refundType: 'ORIGIN_CHAIN', recipient: u1, recipientType: 'DESTINATION_CHAIN', deadline: '2026-12-28T10:30:00.000Z', confidentiality: 'basic' }, quote: { amountIn: '5000000000000000000', amountInFormatted: '5.0', amountInUsd: '4.99', minAmountIn: '5000000000000000000', amountOut: '600000', amountOutFormatted: '0.006', amountOutUsd: '4.70', minAmountOut: '590000', timeWhenInactive: '2026-12-31T10:30:00.000Z', depositAddress: '0x4444444444444444444444444444444444444444', deadline: '2026-12-31T10:30:00.000Z', timeEstimate: 90, refundFee: '1000', withdrawFee: '32000' } });
  void it('accepts a good quote and agrees with the official library', () => {
    const r = sign(good()); assert.equal(checkQuote(r, want, pk).payTo, '0x4444444444444444444444444444444444444444'); assert.ok(verifyQuoteSignature(r as any, 'ed25519:' + pk)); assert.ok(!signatureOk(r));
  });
  void it('refuses a server that changes anything, signed or not', () => {
    const edits: [string, (r: any) => void][] = [['Zcash', (r) => { r.quoteRequest.recipient = make([2, 3]); }], ['refunds', (r) => { r.quoteRequest.refundTo = '0x' + '1'.repeat(40); }], ['amount', (r) => { r.quoteRequest.amount = '1'; }], ['coins', (r) => { r.quoteRequest.destinationAsset = 'nep141:wrap.near'; }], ['route', (r) => { r.quoteRequest.recipientType = 'INTENTS'; }], ['payable', (r) => { r.quoteRequest.dry = true; }], ['old', (r) => { r.timestamp = '2026-12-28T09:00:00.000Z'; }], ['value', (r) => { r.quote.amountOutUsd = '2.00'; }], ['soon', (r) => { r.quote.deadline = '2026-12-28T10:10:00.000Z'; }], ['extra', (r) => { r.quoteRequest.customRecipientMsg = 'x'; }]];
    for (const [word, edit] of edits) { const r: any = good(); edit(r); assert.throws(() => checkQuote(sign(r), want, pk), new RegExp(word), word); const s: any = sign(good()); edit(s); assert.throws(() => checkQuote(s, want, pk), undefined, word + ' unsigned'); }
    const s: any = sign(good()); s.quote.depositAddress = '0x' + '6'.repeat(40); assert.throws(() => checkQuote(s, want, pk), /sign/);
    const c: any = sign(good()); c.quoteRequest.confidentiality = 'public'; assert.ok(checkQuote(c, want, pk), 'the private setting is NOT signed, so the app must check it another way');
  });
});

// The browser checks NEAR's signed quote itself, so our own server cannot swap in another address.
import { ed25519 } from '@noble/curves/ed25519.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { utf8ToBytes } from './bytes.ts';
export const ONECLICK_KEY = 'reYaWhvwu8Jzo3WUM3zhn6VrhuMEF4eADL17qtRVifc';
export const USDT_BSC = 'nep141:bnb-0x55d398326f99059ff775485246999027b3197955.omdep.near', ZEC = 'nep141:zec.omft.near';
const ABC = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
export function unbase58(s: string, size: number): Uint8Array { let n = 0n; for (const c of s) { const i = ABC.indexOf(c); if (i < 0) throw new Error('bad base58'); n = n * 58n + BigInt(i); } const out = new Uint8Array(size); for (let i = size - 1; i >= 0; i--) { out[i] = Number(n & 255n); n >>= 8n; } if (n) throw new Error('too long'); return out; }
export function base58(b: Uint8Array): string { let n = 0n; for (const x of b) n = n * 256n + BigInt(x); let s = ''; while (n) { s = ABC[Number(n % 58n)] + s; n /= 58n; } for (const x of b) { if (x) break; s = '1' + s; } return s; }
const REQUEST = ['dry', 'swapType', 'slippageTolerance', 'originAsset', 'depositType', 'destinationAsset', 'amount', 'refundTo', 'refundType', 'recipient', 'recipientType', 'deadline'];
const OPTIONAL = ['quoteWaitingTimeMs', 'referral', 'virtualChainRecipient', 'virtualChainRefundRecipient', 'customRecipientMsg'];
const QUOTE = ['amountIn', 'amountInFormatted', 'amountInUsd', 'minAmountIn', 'amountOut', 'amountOutFormatted', 'amountOutUsd', 'minAmountOut', 'depositAddress', 'depositMemo', 'deadline', 'timeWhenInactive', 'timeEstimate', 'refundFee', 'withdrawFee', 'virtualChainRecipient', 'virtualChainRefundRecipient', 'customRecipientMsg'];
type Json = Record<string, any>;
export function signedText(r: Json): string {
  const all: Json = {};
  for (const k of REQUEST) all[k] = r.quoteRequest[k];
  for (const k of OPTIONAL) if (r.quoteRequest[k]) all[k] = r.quoteRequest[k];
  for (const k of QUOTE) if (r.quote[k] !== undefined && r.quote[k] !== null) all[k] = r.quote[k];
  all.timestamp = r.timestamp;
  return JSON.stringify(Object.fromEntries(Object.keys(all).filter((k) => all[k] !== undefined).sort().map((k) => [k, all[k]])));
}
export function signatureOk(r: Json, key = ONECLICK_KEY): boolean {
  try { return ed25519.verify(unbase58(String(r.signature).replace('ed25519:', ''), 64), utf8ToBytes(base58(sha256(utf8ToBytes(signedText(r))))), unbase58(key, 32)); } catch { return false; }
}
/** NEAR keeps a small fee when it refunds, so a little less than the reward comes back. How much of this balance is the refund? Nothing below 95% of the reward counts,
 *  because the address is public and anyone can send it a little. Never more than the reward, for the same reason. */
export const refundOf = (balance: bigint, reward: bigint): bigint => (balance * 100n < reward * 95n ? 0n : balance > reward ? reward : balance);
/** Returns the address to pay, or throws with the first thing that is wrong. */
export function checkQuote(r: Json, want: { reward: bigint; recipient: string; refundTo: string; now: number; minValue?: number }, key = ONECLICK_KEY): { payTo: `0x${string}`; zec: string; minZec: string } {
  const q = r.quoteRequest ?? {}, a = r.quote ?? {}; const need = (ok: unknown, what: string) => { if (!ok) throw new Error(what); };
  need(signatureOk(r, key), 'NEAR did not sign this quote.');
  need(q.dry === false && q.swapType === 'EXACT_INPUT', 'This is not a payable quote.');
  need(q.originAsset === USDT_BSC && q.destinationAsset === ZEC, 'This quote is for other coins.');
  need(q.depositType === 'ORIGIN_CHAIN' && q.recipientType === 'DESTINATION_CHAIN' && q.refundType === 'ORIGIN_CHAIN', 'This quote takes another route.');
  need(BigInt(q.amount) === want.reward && BigInt(a.amountIn) === want.reward, 'This quote is for another amount.');
  need(q.recipient === want.recipient, 'This quote pays another Zcash address.');
  need(String(q.refundTo).toLowerCase() === want.refundTo.toLowerCase(), 'This quote refunds another address.');
  need(!q.virtualChainRecipient && !q.customRecipientMsg && !a.depositMemo, 'This quote has an unexpected extra field.');
  need(/^0x[0-9a-fA-F]{40}$/.test(a.depositAddress ?? ''), 'This quote has no address to pay.');
  need(Date.parse(a.deadline) / 1000 > want.now + 1800, 'This quote runs out too soon.');
  need(Math.abs(Date.parse(r.timestamp) / 1000 - want.now) < 600, 'This quote is old.');
  need(Number(a.amountOutUsd) >= Number(a.amountInUsd) * (want.minValue ?? 0.9) - 0.5, 'This quote loses too much value.');
  return { payTo: a.depositAddress, zec: a.amountOutFormatted, minZec: a.minAmountOut };
}

// Small wording helpers used by more than one page.
export const day = (seconds: number) => new Date(seconds * 1000).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
export const clock = (ms: number) => new Date(ms).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
export const short = (address: string) => `${address.slice(0, 6)}…${address.slice(-4)}`;
export const usdt = (amount: bigint | string) => { const n = typeof amount === 'bigint' ? Number(amount) / 1e18 : Number(amount); return n.toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); };
/** What came back after a refund, and what NEAR kept. The numbers are the real ones, read from BNB Chain. */
export const refundWords = (reward: bigint, back: bigint, more = false) => { const kept = reward - back; return `${usdt(back)} USDT is at your code’s address.${kept > 0n ? ` NEAR kept ${kept < 5n * 10n ** 15n ? 'less than 0.01' : usdt(kept)} USDT for the ${more ? 'refunds' : 'refund'}.` : ''}`; };
/** The length that counts: bytes, after the same tidying that the envelope does. */
export const bytes = (text: string) => new TextEncoder().encode(text.normalize('NFC')).length;

/** What each step proves. "Released" is not "arrived". Every page uses these words, and only on this evidence. */
export type Evidence = {
  /** Did BNB Chain show the contract's own event for this case, tip, amount and address? Undefined: not seen yet. */
  released?: boolean;
  /** NEAR's own status word, or SIMULATED on testnet. */
  near: string; zcash: string;
  /** Do both BNB Chain servers show the refund, at least 95% of the reward, at the claim key's address? */
  back: boolean;
};
/** "Still checking" means that there is no real answer yet. It is neither paid nor failed. "Unclear" means that an answer came, but it does not add up. */
export type Word = 'Swapping' | 'Swapped' | 'Refunded' | 'Still checking' | 'Unclear' | 'Simulated';
export function wordFor(e: Evidence): Word {
  if (!e.released) return 'Still checking';
  if (e.near === 'SIMULATED') return 'Simulated';
  if (e.near === 'SUCCESS') return e.zcash ? 'Swapped' : 'Swapping'; // Without a Zcash transaction there is nothing to show for it yet.
  if (e.near === 'REFUNDED') return e.back ? 'Refunded' : 'Still checking'; // NEAR says so, but the money has not been seen.
  if (['PENDING_DEPOSIT', 'KNOWN_DEPOSIT_TX', 'PROCESSING'].includes(e.near)) return 'Swapping';
  return ['FAILED', 'INCOMPLETE_DEPOSIT'].includes(e.near) ? 'Unclear' : 'Still checking';
}

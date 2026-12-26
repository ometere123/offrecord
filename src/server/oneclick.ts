// NEAR's private swap service. The key never leaves the server, and NEAR's answer goes back to the page unchanged so the page can check the signature.
import { NEAR_ORIGIN } from '../settings.ts';
import { USDT_BSC, ZEC } from '../core/quote.ts';

export type NearSetup = { key?: string; privateRoute: boolean; call: typeof fetch };
/** NEAR's own status words, and nothing else. */
export const WORDS = ['PENDING_DEPOSIT', 'KNOWN_DEPOSIT_TX', 'PROCESSING', 'SUCCESS', 'REFUNDED', 'INCOMPLETE_DEPOSIT', 'FAILED'];

async function near(s: NearSetup, path: string, body?: object): Promise<{ status: number; json: any }> {
  const headers: Record<string, string> = { 'content-type': 'application/json' }; if (s.key) headers['X-API-Key'] = s.key;
  const r = await s.call(NEAR_ORIGIN + path, { method: body ? 'POST' : 'GET', headers, ...(body ? { body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(25_000) });
  return { status: r.status, json: await r.json().catch(() => null) };
}
export type Ask = { reward: bigint; recipient: string; refundTo: string; company: string; now: number };
const request = (a: Ask) => ({
  dry: false, swapType: 'EXACT_INPUT', slippageTolerance: 200, originAsset: USDT_BSC, depositType: 'ORIGIN_CHAIN', destinationAsset: ZEC, amount: String(a.reward), recipient: a.recipient, recipientType: 'DESTINATION_CHAIN',
  refundTo: a.refundTo, refundType: 'ORIGIN_CHAIN', deadline: new Date((a.now + 30 * 60) * 1000).toISOString(),
});
/** NEAR's terms ask for the real origin of the money to be visible, so connectedWallets names the company. */
export async function quote(s: NearSetup, a: Ask): Promise<unknown> {
  const r = await near(s, '/v0/quote', { ...request(a), connectedWallets: [a.company], ...(s.privateRoute ? { confidentiality: 'basic' } : {}) });
  if (r.status >= 300 || !r.json?.quote?.depositAddress) throw new Error('near');
  return r.json;
}
/** An ordinary quote that nobody ever funds. The page looks for both, to see that NEAR's public page finds this one and not the private one.
 *  It names only an address made for this purpose, so it says nothing about the tipster. */
export async function ordinary(s: NearSetup, a: Ask, recipient: string): Promise<string> {
  const r = await near({ ...s, key: undefined }, '/v0/quote', request({ ...a, recipient, refundTo: a.company }));
  if (r.status >= 300 || !r.json?.quote?.depositAddress) throw new Error('near');
  return String(r.json.quote.depositAddress);
}
/** Only the status word, the ZEC amount and the Zcash transaction. */
export async function status(s: NearSetup, depositAddress: string): Promise<{ word: string; zec: string; zcash: string }> {
  const r = await near(s, `/v0/status?depositAddress=${depositAddress}`), d = r.json?.swapDetails ?? {};
  return { word: WORDS.includes(r.json?.status) ? r.json.status : 'UNKNOWN', zec: String(d.amountOutFormatted ?? ''), zcash: String(d.destinationChainTxHashes?.[0]?.hash ?? '') };
}
/** Tells NEAR about the deposit, so it starts sooner. It would notice by itself, so a failure here changes nothing. */
export const deposited = (s: NearSetup, depositAddress: string, txHash: string) => near(s, '/v0/deposit/submit', { depositAddress, txHash }).then(() => {}, () => {});

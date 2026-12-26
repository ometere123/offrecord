// Runs on the owner's own computer, for run R3 only. It signs one claim with the callback code, and the code never leaves that computer: this program makes no network call at all.
// real-run.ts turns it into one file, with NEAR's quote inside. What it prints is safe to send, because it can only pay the one address in that quote, for 20 minutes.
import { requestText } from '../src/api.ts';
import { toHex } from '../src/core/bytes.ts';
import { claimTypedData } from '../src/core/claim.ts';
import { keysFrom, readCode } from '../src/core/code.ts';
import { checkQuote } from '../src/core/quote.ts';

export type Request = { chain: 56 | 97; contract: `0x${string}`; tipId: number; claimKey: string; payTo: `0x${string}`; zec: string; asks: string; made: number; quote: any };
export type Signed = { tipId: number; payTo: `0x${string}`; validUntil: number; lockKey: `0x${string}`; signature: `0x${string}`; questions: { time: number; signature: `0x${string}` }[] };
declare const R3_REQUEST: Request; const r = R3_REQUEST, now = () => Math.floor(Date.now() / 1000), stop = (why: string): never => { console.error(`\nStopped: ${why} Nothing was signed.`); process.exit(1); };

/** Reads one line without showing it. */
function hidden(): Promise<string> {
  return new Promise((yes) => { const i = process.stdin; let t = ''; i.setEncoding('utf8'); if (i.isTTY) i.setRawMode(true); i.resume();
    const end = () => { if (i.isTTY) i.setRawMode(false); i.pause(); i.removeAllListeners('data'); yes(t); };
    i.on('data', (d) => { for (const c of String(d)) { if (c === '\r' || c === '\n') return end(); if (c === '\u0003') process.exit(1); if (c === '\u007f' || c === '\b') t = t.slice(0, -1); else t += c; } }); i.on('end', end); });
}

console.log(`This signs one claim for tip ${r.tipId}. It is run R3, a refund that we cause on purpose.\n`);
if (now() - r.made > 600) stop('this file is more than 10 minutes old, so the quote inside is too old. Ask for a new one.');
if (r.chain === 56) { try { if (checkQuote(r.quote, { reward: BigInt(r.asks), recipient: r.zec, refundTo: r.claimKey, now: now() }).payTo !== r.payTo) throw new Error('This quote has another address to pay.'); } catch (e) { stop((e as Error).message); } }
console.log(r.chain === 56 ? `NEAR signed a quote for ${Number(BigInt(r.asks) / 10n ** 16n) / 100} USDT. The contract pays less, so NEAR has to send it back to your code's own address.\nIf NEAR did swap it, the ZEC would go to your address ending in ${r.zec.slice(-10)}. Check those letters.\n` : 'This is a rehearsal on the test network. NEAR has no test network, so a stand-in plays its part.\n');
console.log('Type or paste your callback code and press Enter. It stays hidden, and it stays on this computer:'); const typed = await hidden(); let secret: Uint8Array; try { secret = readCode(typed); } catch { stop('that code has a typing mistake.'); }
const k = keysFrom(secret!), key = k.account; if (key.address.toLowerCase() !== r.claimKey.toLowerCase()) stop('that code belongs to another tip.');
const at = now(), claim = { tipId: r.tipId, payTo: r.payTo, validUntil: at + 1200, lockKey: toHex(k.lockKey) }, signature = await key.signTypedData(claimTypedData(r.chain, r.contract, claim));
// Each of these lets our API answer one question, "what happened to this payout?", within five minutes of its time. They can't move anything.
const questions = await Promise.all([0, 1, 2, 3, 4].map(async (i) => { const time = at + 120 + i * 480; return { time, signature: await key.signMessage({ message: requestText('payout', r.chain, r.tipId, '-', time) }) }; }));
console.log(`\nSigned. Send this one line back, within 10 minutes. It does not contain your code:\n\n${JSON.stringify({ ...claim, signature, questions } satisfies Signed)}`);

// A small puzzle, so that filling an inbox with junk costs the sender something. No account needed.
import { sha256 } from '@noble/hashes/sha2.js';
import { concatBytes, fromHex, u32, utf8ToBytes } from './bytes.ts';
export const BITS = 18;
const head = (caseId: number, claimKey: string, envelope: Uint8Array) => concatBytes(utf8ToBytes('offrecord/v1/stamp'), u32(caseId), fromHex(claimKey), sha256(envelope));
const zeros = (h: Uint8Array) => { let n = 0; for (const b of h) { if (!b) { n += 8; continue; } return n + Math.clz32(b) - 24; } return n; };
export const stampOk = (caseId: number, claimKey: string, envelope: Uint8Array, nonce: number, bits = BITS) => Number.isInteger(nonce) && nonce >= 0 && nonce < 2 ** 32 && zeros(sha256(concatBytes(head(caseId, claimKey, envelope), u32(nonce)))) >= bits;
export function makeStamp(caseId: number, claimKey: string, envelope: Uint8Array, bits = BITS): number {
  const buf = concatBytes(head(caseId, claimKey, envelope), u32(0)), view = new DataView(buf.buffer), at = buf.length - 4;
  for (let n = 0; n < 2 ** 32; n++) { view.setUint32(at, n); if (zeros(sha256(buf)) >= bits) return n; }
  throw new Error('No stamp found.');
}

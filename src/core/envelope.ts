// A sealed tip is always exactly 2,048 bytes, whatever it says.
import { xchacha20poly1305 } from '@noble/ciphers/chacha.js';
import { x25519 } from '@noble/curves/ed25519.js';
import { hkdf } from '@noble/hashes/hkdf.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { randomBytes } from '@noble/hashes/utils.js';
import { concatBytes, fromHex, u16, u32, utf8ToBytes } from './bytes.ts';

export const SIZE = 2048, MAX_MESSAGE = 1200, MAX_LOCKED = 600;
const PLAIN = SIZE - 1 - 32 - 24 - 16; // 1,975
/** Everything the envelope is tied to. A copy posted under another key or case does not open. */
export type Bound = { chainId: number; contract: string; caseId: number; claimKey: string; lockHash: string };
const aad = (b: Bound) => concatBytes(utf8ToBytes('offrecord/v1'), u32(b.chainId), fromHex(b.contract), u32(b.caseId), fromHex(b.claimKey), fromHex(b.lockHash));
const keyFor = (shared: Uint8Array, eph: Uint8Array, inbox: Uint8Array) => hkdf(sha256, shared, concatBytes(eph, inbox), utf8ToBytes('offrecord/v1/tip'), 32);

export function seal(o: { message: string; locked?: string; lockKey: Uint8Array; inboxKey: Uint8Array; bound: Bound; rnd?: (n: number) => Uint8Array }): Uint8Array {
  const rnd = o.rnd ?? randomBytes;
  const message = utf8ToBytes(o.message.normalize('NFC')), locked = utf8ToBytes((o.locked ?? '').normalize('NFC'));
  if (!message.length || message.length > MAX_MESSAGE) throw new Error('The tip is empty or too long.');
  if (locked.length > MAX_LOCKED) throw new Error('The locked part is too long.');
  let lockedBox = new Uint8Array(0);
  if (locked.length) { const n = rnd(24); lockedBox = concatBytes(n, xchacha20poly1305(o.lockKey, n).encrypt(locked)); }
  const plain = new Uint8Array(PLAIN);
  plain.set(concatBytes(u16(message.length), message, u16(lockedBox.length), lockedBox));
  const eph = rnd(32), ephPub = x25519.getPublicKey(eph), nonce = rnd(24);
  const key = keyFor(x25519.getSharedSecret(eph, o.inboxKey), ephPub, o.inboxKey);
  return concatBytes(Uint8Array.of(1), ephPub, nonce, xchacha20poly1305(key, nonce, aad(o.bound)).encrypt(plain));
}
export function open(envelope: Uint8Array, inboxSecret: Uint8Array, bound: Bound): { message: string; lockedBox: Uint8Array } {
  if (envelope.length !== SIZE || envelope[0] !== 1) throw new Error('Not an Offrecord envelope.');
  const ephPub = envelope.slice(1, 33), nonce = envelope.slice(33, 57), inbox = x25519.getPublicKey(inboxSecret);
  const plain = xchacha20poly1305(keyFor(x25519.getSharedSecret(inboxSecret, ephPub), ephPub, inbox), nonce, aad(bound)).decrypt(envelope.slice(57));
  const at = (i: number) => (plain[i] << 8) | plain[i + 1];
  const a = at(0); if (a > MAX_MESSAGE) throw new Error('Broken envelope.');
  const b = at(2 + a); if (b > MAX_LOCKED + 40) throw new Error('Broken envelope.');
  return { message: new TextDecoder().decode(plain.slice(2, 2 + a)), lockedBox: plain.slice(4 + a, 4 + a + b) };
}
export const unlock = (lockedBox: Uint8Array, lockKey: Uint8Array) => new TextDecoder().decode(xchacha20poly1305(lockKey, lockedBox.slice(0, 24)).decrypt(lockedBox.slice(24)));

/** The company's inbox key comes from one wallet signature, so there is no file to lose. */
export const inboxMessage = (chainId: number, contract: string) => `Offrecord inbox key, version 1\n\nSigning this opens your sealed tips. It moves no money.\nOnly sign it on the official Offrecord site.\n\nChain: ${chainId}\nContract: ${contract.toLowerCase()}`;
export const inboxSecretFrom = (signature: Uint8Array) => hkdf(sha256, signature, utf8ToBytes('offrecord/v1'), utf8ToBytes('inbox'), 32);

// The callback code is the only thing a tipster keeps. Everything else is derived from it.
import { hkdf } from '@noble/hashes/hkdf.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { keccak_256 } from '@noble/hashes/sha3.js';
import { randomBytes } from '@noble/hashes/utils.js';
import { privateKeyToAccount } from 'viem/accounts';
import { concatBytes, toHex, utf8ToBytes } from './bytes.ts';

const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'; // Crockford base32: no I, L, O, U
const SALT = utf8ToBytes('offrecord/v1');

function encode32(bytes: Uint8Array): string {
  let bits = 0, acc = 0, out = '';
  for (const b of bytes) { acc = (acc << 8) | b; bits += 8; while (bits >= 5) { bits -= 5; out += ALPHABET[(acc >> bits) & 31]; } }
  if (bits) out += ALPHABET[(acc << (5 - bits)) & 31];
  return out;
}
const check = (secret: Uint8Array) => { const h = sha256(concatBytes(SALT, utf8ToBytes('/check'), secret)); return ALPHABET[h[0] & 31] + ALPHABET[h[1] & 31]; };

/** 16 random bytes, shown as 7 groups of 4: 26 characters of secret and 2 to catch typing mistakes. */
export function newCode(secret = randomBytes(16)): string {
  return (encode32(secret) + check(secret)).match(/.{4}/g)!.join('-');
}
export function readCode(text: string): Uint8Array {
  const s = text.toUpperCase().replace(/[^0-9A-Z]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
  if (s.length !== 28) throw new Error('A callback code has 28 characters.');
  let bits = 0, acc = 0; const out: number[] = [];
  for (const c of s.slice(0, 26)) { const v = ALPHABET.indexOf(c); if (v < 0) throw new Error('That character is not used in a callback code.'); acc = ((acc << 5) | v) & 0xffff; bits += 5; if (bits >= 8) { bits -= 8; out.push((acc >> bits) & 255); } }
  const secret = Uint8Array.from(out);
  if (secret.length !== 16 || check(secret) !== s.slice(26)) throw new Error('That code has a typing mistake.');
  return secret;
}
const N = 0xfffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364141n;
export function keysFrom(secret: Uint8Array) {
  const wide = hkdf(sha256, secret, SALT, utf8ToBytes('claim'), 48);
  const scalar = (BigInt(toHex(wide)) % (N - 1n)) + 1n;
  const account = privateKeyToAccount(`0x${scalar.toString(16).padStart(64, '0')}`);
  const lockKey = hkdf(sha256, secret, SALT, utf8ToBytes('lock'), 32);
  return { account, lockKey, lockHash: toHex(keccak_256(lockKey)) };
}

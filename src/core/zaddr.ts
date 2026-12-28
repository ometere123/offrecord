// Accept only a Zcash unified address that can receive privately (ZIP 316), and refuse one that also has a public part.
import { blake2b } from '@noble/hashes/blake2.js';
import { utf8ToBytes } from './bytes.ts';
const CS = 'qpzry9x8gf2tvdw0s3jn54khce6mua7l';
const GEN = [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3];
export function polymod(values: number[]): number { let c = 1; for (const v of values) { const b = c >>> 25; c = ((c & 0x1ffffff) << 5) ^ v; for (let i = 0; i < 5; i++) if ((b >>> i) & 1) c ^= GEN[i]; } return c >>> 0; }
export const hrpExpand = (h: string) => [...[...h].map((x) => x.charCodeAt(0) >> 5), 0, ...[...h].map((x) => x.charCodeAt(0) & 31)];
const xor = (a: Uint8Array, b: Uint8Array) => a.map((v, i) => v ^ b[i]);
const pers = (tag: string, i: number, j = 0) => { const p = new Uint8Array(16); p.set(utf8ToBytes(tag)); p[13] = i; p[14] = j & 255; p[15] = j >> 8; return p; };
const H = (i: number, u: Uint8Array, len: number) => blake2b(u, { dkLen: len, personalization: pers('UA_F4Jumble_H', i) });
const G = (i: number, u: Uint8Array, len: number) => { const out = new Uint8Array(len); for (let j = 0; j * 64 < len; j++) out.set(blake2b(u, { dkLen: 64, personalization: pers('UA_F4Jumble_G', i, j) }).slice(0, len - j * 64), j * 64); return out; };
export function f4(m: Uint8Array, inverse: boolean): Uint8Array {
  const l = Math.min(64, m.length >> 1), r = m.length - l; let a = m.slice(0, l), b = m.slice(l);
  if (inverse) { a = xor(a, H(1, b, l)); b = xor(b, G(1, a, r)); a = xor(a, H(0, b, l)); b = xor(b, G(0, a, r)); }
  else { b = xor(b, G(0, a, r)); a = xor(a, H(0, b, l)); b = xor(b, G(1, a, r)); a = xor(a, H(1, b, l)); }
  const out = new Uint8Array(m.length); out.set(a); out.set(b, l); return out;
}
export type ZAddress = { ok: true; address: string } | { ok: false; why: string };
export function checkZcashAddress(text: string): ZAddress {
  const s = text.replace(/\s+/g, '').toLowerCase(); const no = (why: string): ZAddress => ({ ok: false, why });
  if (!s) return no('Paste your Zcash address. It starts with u1.');
  if (/^(t1|t3|tex1)/.test(s)) return no('This is a public Zcash address. Anyone could watch it. Use one that starts with u1.');
  if (s.startsWith('zs1')) return no('This is an older private address. Ask your wallet for the one that starts with u1.');
  if (/^(utest1|ztestsapling)/.test(s)) return no('This is a test address. Use a real one that starts with u1.');
  if (!/^u1[a-z0-9]{40,1200}$/.test(s)) return no('A private Zcash address starts with u1.');
  const data = [...s.slice(2)].map((c) => CS.indexOf(c));
  if (data.includes(-1) || polymod([...hrpExpand('u'), ...data]) !== 0x2bc830a3) return no('This address has a typing mistake or a missing part.');
  const bytes: number[] = []; let acc = 0, bits = 0; for (const w of data.slice(0, -6)) { acc = ((acc << 5) | w) & 0xfff; bits += 5; if (bits >= 8) { bits -= 8; bytes.push((acc >> bits) & 255); } }
  if (bytes.length < 48) return no('This address is too short.');
  const raw = f4(Uint8Array.from(bytes), true), pad = raw.slice(-16);
  if (pad[0] !== 0x75 || pad.slice(1).some(Boolean)) return no('This address could not be read.');
  const kinds: number[] = []; for (let i = 0; i + 1 < raw.length - 16; i += 2 + raw[i + 1]) kinds.push(raw[i]);
  if (kinds.includes(0) || kinds.includes(1)) return no('This address also has a public part. Ask your wallet for a shielded-only address.');
  if (!kinds.includes(3)) return no('This address has no Orchard part, which the payout needs. Ask your wallet for a newer u1 address.');
  return { ok: true, address: s };
}

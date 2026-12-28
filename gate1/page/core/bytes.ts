import { concatBytes, utf8ToBytes } from '@noble/hashes/utils.js';
export { concatBytes, utf8ToBytes };
export const u32 = (n: number) => { const b = new Uint8Array(4); new DataView(b.buffer).setUint32(0, n); return b; };
export const u16 = (n: number) => { const b = new Uint8Array(2); new DataView(b.buffer).setUint16(0, n); return b; };
export const fromHex = (h: string) => Uint8Array.from((h.replace(/^0x/, '').match(/../g) ?? []).map((x) => parseInt(x, 16)));
export const toHex = (b: Uint8Array) => ('0x' + [...b].map((x) => x.toString(16).padStart(2, '0')).join('')) as `0x${string}`;

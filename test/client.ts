import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { x25519 } from '@noble/curves/ed25519.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fromHex, toHex, utf8ToBytes } from '../src/core/bytes.ts';
import { keysFrom, newCode, readCode } from '../src/core/code.ts';
import { MAX_LOCKED, MAX_MESSAGE, open, seal, SIZE, unlock } from '../src/core/envelope.ts';
import { makeStamp, stampOk } from '../src/core/stamp.ts';

const inboxSecret = sha256(utf8ToBytes('company')); const inboxKey = x25519.getPublicKey(inboxSecret);
const secret = fromHex('0x000102030405060708090a0b0c0d0e0f'); const k = keysFrom(secret);
const bound = { chainId: 97, contract: '0x00000000000000000000000000000000000000aa', caseId: 7, claimKey: k.account.address, lockHash: k.lockHash };
let c = 0; const fixed = (n: number) => sha256(utf8ToBytes('rnd' + c++)).slice(0, n);

void describe('callback code', () => {
  void it('survives a round trip, sloppy typing, and catches mistakes', () => {
    for (let i = 0; i < 500; i++) { const code = newCode(); assert.equal(code.length, 34); assert.equal(newCode(readCode(code.toLowerCase().replaceAll('-', ' '))), code); }
    const code = newCode(secret); let caught = 0, tried = 0;
    for (let i = 0; i < code.length; i++) { if (code[i] === '-') continue; const x = code.slice(0, i) + (code[i] === '7' ? '8' : '7') + code.slice(i + 1); tried++; try { readCode(x); } catch { caught++; } }
    console.log('RESULT one-letter typos caught', caught, 'of', tried); assert.ok(caught >= tried - 1);
    assert.throws(() => readCode('ABCD'));
  });
});
void describe('sealed tip', () => {
  const s = (message: string, locked?: string) => seal({ message, locked, lockKey: k.lockKey, inboxKey, bound });
  void it('is always 2,048 bytes and opens only for the company', () => {
    for (const [m, l] of [['x', ''], ['a'.repeat(MAX_MESSAGE), 'b'.repeat(MAX_LOCKED)], ['Ẹ jọ̀ọ́ 🙏 "quoted"\nnew line', 'proof']] as const) {
      const e = s(m, l); assert.equal(e.length, SIZE); const o = open(e, inboxSecret, bound); assert.equal(o.message, m.normalize('NFC'));
      if (l) { assert.equal(unlock(o.lockedBox, k.lockKey), l); assert.throws(() => unlock(o.lockedBox, new Uint8Array(32))); } else assert.equal(o.lockedBox.length, 0);
    }
    assert.throws(() => open(s('hi'), sha256(utf8ToBytes('stranger')), bound));
    assert.throws(() => s('a'.repeat(MAX_MESSAGE + 1))); assert.throws(() => s(''));
  });
  void it('does not open if anyone copies it to another key, case, lock, contract or chain', () => {
    const e = s('hi'); const other = keysFrom(sha256(utf8ToBytes('thief')).slice(0, 16));
    for (const b of [{ claimKey: other.account.address }, { caseId: 8 }, { lockHash: other.lockHash }, { chainId: 56 }, { contract: '0x00000000000000000000000000000000000000ab' }]) assert.throws(() => open(e, inboxSecret, { ...bound, ...b }));
    for (const i of [0, 1, 40, 100, 2047]) { const x = e.slice(); x[i] ^= 1; assert.throws(() => open(x, inboxSecret, bound)); }
  });
  void it('stamp works', () => {
    const e = s('hi'); let t = performance.now(), n = 0; const ms: number[] = [];
    for (let i = 0; i < 4; i++) { const f = s('hi' + i); t = performance.now(); n = makeStamp(7, k.account.address, f); ms.push(Math.round(performance.now() - t)); assert.ok(stampOk(7, k.account.address, f, n)); assert.ok(!stampOk(8, k.account.address, f, n)); }
    console.log('RESULT stamp ms', ms.join(' ')); void e;
  });
  void it('matches the published test vector', () => {
    c = 0; const env = seal({ message: 'The backdoor was added on 3 March.', locked: 'Commit 9f2c1e, line 88.', lockKey: k.lockKey, inboxKey, bound, rnd: fixed });
    const v = { secret: toHex(secret), code: newCode(secret), claimKey: k.account.address, lockKey: toHex(k.lockKey), lockHash: k.lockHash, inboxSecret: toHex(inboxSecret), inboxKey: toHex(inboxKey), bound: { ...bound, claimKey: undefined, lockHash: undefined }, message: 'The backdoor was added on 3 March.', locked: 'Commit 9f2c1e, line 88.', randomness: 'n-th call returns the first k bytes of sha256("rnd" + n), n from 0', envelopeSha256: toHex(sha256(env)), envelopeStart: toHex(env.slice(0, 73)) };
    if (!existsSync('test/vector.json')) writeFileSync('test/vector.json', JSON.stringify(v, null, 2) + '\n');
    assert.deepEqual(JSON.parse(readFileSync('test/vector.json', 'utf8')), JSON.parse(JSON.stringify(v)));
  });
});

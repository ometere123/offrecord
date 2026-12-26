// The public pages: Trace with its live answers and with its saved ones, every link, phone width, keyboard, reduced motion, and a menu that needs no JavaScript.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { after, afterEach, before, beforeEach, describe, it } from 'node:test';
import { encodeFunctionData, parseEther, stringToHex, type Hex } from 'viem';
import { x25519 } from '@noble/curves/ed25519.js';
import { KEPT } from '../cases.config.ts';
import { ATTACKS } from '../src/attacks.ts';
import { OFFRECORD, TOKEN } from '../src/abi.ts';
import { fromHex, toHex } from '../src/core/bytes.ts';
import { claimTypedData } from '../src/core/claim.ts';
import { seal } from '../src/core/envelope.ts';
import { names, open, type Browser } from '../testing/browsers.ts';
import { World } from '../testing/world.ts';

const PAGES = ['/', '/tip', '/tip?line=practice', '/claim', '/desk', '/trace', '/proof', '/judges'], saved = JSON.parse(readFileSync('docs/evidence/trace.json', 'utf8'));

/** The three kept cases again, with the same numbers as on the real test network. Returns the claim that paid the last one. */
async function keep(w: World): Promise<Hex> {
  const on = w.net(97), at = () => Math.floor(Date.now() / 1000), send = (data: Hex, to: Hex = on.contract) => w.send(97, w.company, to, data); await w.openCase(97); await w.openCase(97); await w.openCase(97);
  await w.api('tip', (await w.sealed(97, 1)).body); // Tip 1.
  const secret = fromHex(KEPT.open.inboxKey), R = parseEther('5'); await send(encodeFunctionData({ abi: TOKEN, functionName: 'mint', args: [w.company.address, R] }), on.token); await send(encodeFunctionData({ abi: TOKEN, functionName: 'approve', args: [on.contract, R] }), on.token);
  await send(encodeFunctionData({ abi: OFFRECORD, functionName: 'openCase', args: [R, at() + 7 * 86400, at() + 14 * 86400, toHex(x25519.getPublicKey(secret)), stringToHex('Kept open\nFor Trace.')] }));
  const t2 = await w.sealed(97, KEPT.open.caseId), again = seal({ message: 'Kept.', locked: 'Kept.', lockKey: t2.keys.lockKey, inboxKey: x25519.getPublicKey(secret), bound: { chainId: 97, contract: on.contract, caseId: KEPT.open.caseId, claimKey: t2.keys.account.address, lockHash: t2.body.lockHash } });
  await send(encodeFunctionData({ abi: OFFRECORD, functionName: 'postTip', args: [KEPT.open.caseId, t2.body.claimKey, t2.body.lockHash, toHex(again)] }));
  await w.openCase(97); await w.api('tip', (await w.sealed(97, KEPT.approved.caseId, undefined, 'Kept.', '')).body); await w.approve(97, KEPT.approved.tipId);
  await w.openCase(97); const t4 = await w.sealed(97, KEPT.paid.caseId); await w.api('tip', t4.body); await w.approve(97, KEPT.paid.tipId);
  const claim = { tipId: KEPT.paid.tipId, payTo: '0x00000000000000000000000000000000000000aa' as Hex, validUntil: at() + 1200, lockKey: toHex(t4.keys.lockKey) }, input = encodeFunctionData({ abi: OFFRECORD, functionName: 'claim', args: [claim.tipId, claim.payTo, claim.validUntil, claim.lockKey, await t4.keys.account.signTypedData(claimTypedData(97, on.contract, claim))] });
  await send(input); return input;
}

for (const name of names) void describe(`Public pages, ${name}`, () => {
  let w: World, b: Browser, paid: Hex = '0x'; before(async () => { w = await World.start(); paid = await keep(w); await w.site(); }); after(() => w.stop());
  beforeEach(async () => { w.direct = []; w.meddle = (a) => (a.init.body?.includes('eth_getTransactionByHash') ? { status: 200, body: JSON.stringify({ jsonrpc: '2.0', id: 1, result: { input: paid } }) } : undefined); b = await open(name, { width: 360 }); }); afterEach(() => b.close());

  void it('all six attacks fail, with the contract’s own word, and NEAR’s two answers are shown as they are', async () => {
    w.near.status = (a) => (a === saved.near.ordinary.address ? { status: 200, json: { status: 'PENDING_DEPOSIT' } } : { status: 404, json: { message: 'Deposit address not found' } }); await w.visit(b, '/trace');
    for (const a of ATTACKS) { await b.press(a.button); const said = await b.wait((id: string) => document.querySelector(`[data-attack="${id}"] .said`)?.parentElement!.textContent, a.id); assert.ok(String(said).startsWith(a.expect) && String(said).endsWith('Live'), `${a.id}: ${said}`); }
    await b.press('Ask NEAR now'); await b.see('NEAR’s public page finds the ordinary swap, and not the private one.'); w.near.status = () => ({ status: 200, json: { status: 'PENDING_DEPOSIT' } }); await b.press('Ask NEAR now'); await b.see('That is not what we expected.');
    assert.match(await b.text(), /Waiting for the first real payout/);
  });
  void it('with NEAR and both chain servers down, Trace shows the saved answers and says from when', async () => {
    w.meddle = () => ({ status: 500, body: '' }); await w.visit(b, '/trace'); await b.press('Ask NEAR now'); await b.see('Live check unavailable, showing the saved answer from'); await b.see('Not found');
    const a = ATTACKS[0]!; await b.press(a.button); const said = String(await b.wait((id: string) => document.querySelector(`[data-attack="${id}"] .said`)?.parentElement!.textContent, a.id)); assert.match(said, /^BadSignature.*Saved.*Live check unavailable/);
  });
  void it('every page fits a 360 pixel phone, has one main heading, and no link leads nowhere', async () => {
    const ids = new Map<string, Set<string>>(), links = new Map<string, string>();
    for (const p of PAGES) { await b.go(w.base + p); const r = (await b.run(() => ({ over: document.documentElement.scrollWidth - innerWidth, h1: document.querySelectorAll('h1').length, ids: [...document.querySelectorAll('[id]')].map((e) => e.id), links: [...document.querySelectorAll('a')].map((a) => a.getAttribute('href') ?? '') }))) as { over: number; h1: number; ids: string[]; links: string[] };
      assert.ok(r.over <= 0, `${p} is ${r.over} pixels too wide`); assert.equal(r.h1, 1, `${p} has ${r.h1} main headings`); ids.set(p.split('?')[0]!, new Set(r.ids)); for (const l of r.links) links.set(l.startsWith('#') ? p.split('?')[0]! + l : l, p); }
    for (const [l, from] of links) { const file = /github\.com\/ometere123\/offrecord\/blob\/[^/]+\/([^#]+)/.exec(l)?.[1]; if (file) assert.ok(existsSync(file), `${from} links to ${file}`); else if (l.startsWith('https:')) assert.doesNotMatch(l, /undefined|null/, from); else { const [path, id] = l.split('#') as [string, string?]; assert.equal((await fetch(w.base + path)).status, 200, `${from} links to ${l}`); if (id) assert.ok(ids.get(path.split('?')[0]!)?.has(id), `${from} links to ${l}`); } }
    assert.ok(links.size > 15); assert.equal((await fetch(`${w.base}/hero/1`)).status, 404);
  });
  void it('every button and link can be reached by keyboard, and shows where you are', async () => {
    for (const p of PAGES) { await b.go(w.base + p); await b.run(() => { (window as any).__met = new Set(); (window as any).__plain = []; document.addEventListener('focusin', (e) => { const t = e.target as HTMLElement; (window as any).__met.add(t); const s = getComputedStyle(t); if (s.outlineStyle === 'none' && s.boxShadow === 'none') (window as any).__plain.push(t.outerHTML.slice(0, 80)); }); return true; });
      const all = '#main a[href], #main button:not(:disabled), #main input, #main textarea, #main select, #main summary, footer a, a.brand, .menu summary', shown = `[...document.querySelectorAll('${all}')].filter((e) => e.checkVisibility() && (!e.closest('details:not([open])') || e.matches('summary')))`;
      const count = Number(await b.run(new Function(`return ${shown}.length`))); for (let i = 0; i < count + 12; i++) await b.key('Tab'); const missed = await b.run(new Function(`return ${shown}.filter((e) => !window.__met.has(e) && !(e.type === 'radio')).map((e) => e.outerHTML.slice(0, 90))`)); assert.deepEqual(missed, [], p); assert.deepEqual(await b.run(() => (window as any).__plain), [], p); }
  });
  void it('with reduced motion nothing moves, and the menu opens without JavaScript', async () => {
    const still = await open(name, { width: 360, still: true }); try { for (const p of PAGES) { await still.go(w.base + p); await new Promise((r) => setTimeout(r, 300)); assert.deepEqual(await still.run(() => document.getAnimations().filter((a) => a.playState === 'running').map((a) => (a as CSSAnimation).animationName ?? 'transition')), [], p); } } finally { await still.close(); }
    const plain = await open(name, { width: 360, noScript: true }); try { for (const p of ['/', '/tip', '/claim']) { await plain.go(w.base + p); await plain.tap('.menu summary'); await plain.see('For companies'); } } finally { await plain.close(); }
  });
});

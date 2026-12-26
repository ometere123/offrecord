// The tip page when things go wrong: no line, a lost line, a dishonest server, a double click. And what the page itself is allowed to do.
import assert from 'node:assert/strict';
import { after, afterEach, before, beforeEach, describe, it } from 'node:test';
import { API_ORIGIN } from '../src/settings.ts';
import { names, open, type Browser } from '../testing/browsers.ts';
import { World, type Asked } from '../testing/world.ts';

const TIP = 'What do you know?', codeOn = (b: Browser) => b.run(() => document.querySelector('[data-code]')!.textContent) as Promise<string>;
const deadLine = { setup: 'connect attempts exhausted' };

for (const name of names) void describe(`Send a tip, ${name}`, () => {
  let w: World, b: Browser, caseId = 0; before(async () => { w = await World.start(); caseId = await w.openCase(56); process.env.TEST_CASES = String(caseId); await w.site(); }); after(() => w.stop());
  beforeEach(async () => { w.asked = []; w.direct = []; w.plans = []; w.openings = []; w.meddle = undefined; b = await open(name, { width: 360 }); }); afterEach(() => b.close());
  const write = async () => { await w.visit(b, '/tip'); await b.see('Who sold our customer list?'); await b.fill(TIP, 'The night shift account downloaded it.'); await b.press('Open a private line'); await b.see('Private line open. Websites now see'); };
  const sealed = async () => { await write(); await b.press('Seal my tip'); await b.see('Write this down.'); const code = await codeOn(b); await b.fill('Type the last 4 characters', code.slice(-4)); return code; };
  const posts = () => w.asked.filter((a) => a.url === `${API_ORIGIN}/v1/tip`).length;

  void it('with Nym switched off, nothing reaches any server, and what was typed stays', async () => {
    w.plans = [deadLine, deadLine, deadLine]; await w.visit(b, '/tip'); await b.fill(TIP, 'Half-written.'); await b.press('Open a private line'); await b.see('The private line did not open. Nothing was sent. Try again.', 30_000); await b.see('Attempt 3 of 3');
    assert.equal(w.asked.length + w.direct.length, 0); assert.equal(await b.run(() => [...document.querySelectorAll('button')].find((x) => x.textContent === 'Seal my tip')!.disabled), true); assert.equal(await b.run(() => (document.getElementById('message') as HTMLTextAreaElement).value), 'Half-written.');
    assert.equal(new Set(w.openings.map((o) => o.name)).size, 3); assert.equal(new Set(w.openings.map((o) => o.password)).size, 3); await b.press('Open a private line'); await b.see('Private line open.'); // The fourth works, without a reload.
  });

  void it('two different inbox keys stop the tip', async () => {
    await write(); const [, two] = w.net(56).servers; w.meddle = async (a: Asked) => { if (!a.url.startsWith(two)) return undefined; const list = JSON.parse(await w.chainAnswer(two, a.init.body!)); const d = list[2].result as string, at = 2 + 64 * 8; list[2].result = d.slice(0, at) + 'ab'.repeat(32) + d.slice(at + 64); return { status: 200, body: JSON.stringify(list) }; };
    await b.press('Seal my tip'); await b.see('Two BNB Chain servers gave different answers about this case, so one of them is wrong. Nothing was sent.'); w.meddle = async (a) => (a.url.startsWith(two) ? { status: 500, body: '' } : undefined); await b.press('Seal my tip'); await b.see('Two servers have to agree on the company’s key', 30_000); assert.equal(posts(), 0);
  });

  void it('a double click sends one tip', async () => {
    const code = await sealed(); await b.run(() => { const p = [...document.querySelectorAll('button')].find((x) => x.textContent === 'Send my sealed tip')!; p.click(); p.click(); return true; }); await b.see('Your sealed tip is on BNB Chain.', 30_000); assert.equal(posts(), 1); assert.ok((await w.status(56, code)).tipId);
  });

  void it('a line that is lost while sending does not lose or repeat the tip', async () => {
    const code = await sealed(); let first = true; w.meddle = async (a) => { if (a.url !== `${API_ORIGIN}/v1/tip` || !first) return undefined; first = false; await w.api('tip', JSON.parse(a.init.body!)); return 'lost'; }; // It landed, but the answer never came back.
    await b.press('Send my sealed tip'); await b.see('Your sealed tip is on BNB Chain.', 40_000); assert.equal(posts(), 1); assert.ok((await w.status(56, code)).tipId); assert.equal(w.openings.length, 2);
  });

  void it('a tip that never landed says so, and goes again with the same code', async () => {
    const code = await sealed(); let first = true; w.meddle = async (a) => { if (a.url !== `${API_ORIGIN}/v1/tip` || !first) return undefined; first = false; return { status: 502, body: '{"error":"unavailable"}' }; };
    await b.press('Send my sealed tip'); await b.see('Your tip has not landed', 45_000); assert.equal((await w.status(56, code)).tipId, 0); await b.press('Send it again'); await b.see('Your sealed tip is on BNB Chain.', 30_000); assert.equal(await codeOn(b), code); assert.ok((await w.status(56, code)).tipId);
  });

  void it('when the relay is resting, it says so and gives the values to post directly', async () => { await sealed(); w.meddle = (a) => (a.url === `${API_ORIGIN}/v1/tip` ? { status: 429, body: '{"error":"resting"}' } : undefined); await b.press('Send my sealed tip'); await b.see('Relay is resting.'); await b.see('Post the sealed tip yourself'); });

  for (const path of ['/tip', '/claim']) void it(`${path} refuses fetch, beacon, image, WebSocket, iframe, WebRTC and more, and leaves nothing in storage`, async () => {
    await w.visit(b, path); const before = w.direct.length;
    const r = (await b.run(async (api: string) => {
      const out: Record<string, string> = {}, blocked: string[] = [], z = (ms: number) => new Promise((y) => setTimeout(y, ms)); document.addEventListener('securitypolicyviolation', (e) => blocked.push(e.effectiveDirective));
      const t = async (n: string, f: () => unknown) => { try { const v = await f(); out[n] = v === false ? 'refused' : 'WENT THROUGH'; } catch { out[n] = 'refused'; } };
      await t('fetch', () => fetch(api)); await t('XMLHttpRequest', () => new XMLHttpRequest()); await t('sendBeacon', () => navigator.sendBeacon(api, 'x')); await t('EventSource', () => new EventSource(api)); await t('WebSocket', () => new WebSocket('wss://example.com')); await t('WebRTC', () => new (window as any).RTCPeerConnection());
      const frame = document.createElement('iframe'); document.body.append(frame); await t('fetch from a blank frame', () => (frame.contentWindow as any).fetch(api)); await t('image', () => new Promise((y, n) => { const i = new Image(); i.onload = y; i.onerror = n; i.src = `${api}/x.png`; }));
      const f2 = document.createElement('iframe'); f2.src = api; document.body.append(f2); const s = document.createElement('script'); s.src = `${api}/x.js`; document.body.append(s); const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = `${api}/x.css`; document.head.append(l); const p = document.createElement('link'); p.rel = 'prefetch'; p.href = `${api}/y`; document.head.append(p);
      const form = document.createElement('form'); form.action = api; form.method = 'post'; form.target = 'x'; document.body.append(form); form.submit(); await z(700); frame.remove(); f2.remove(); return { out, blocked: [...new Set(blocked)] };
    }, API_ORIGIN)) as { out: Record<string, string>; blocked: string[] };
    for (const [how, what] of Object.entries(r.out)) assert.equal(what, 'refused', how); for (const d of ['img-src', 'script-src-elem', 'style-src-elem', 'form-action']) assert.ok(r.blocked.includes(d), `${d} in ${r.blocked}`); assert.equal(w.direct.length, before, `it reached ${w.direct.map((a) => a.url)}`);
    assert.deepEqual(await b.run(async () => [(await indexedDB.databases()).length, Object.keys(localStorage).length, Object.keys(sessionStorage).length, document.cookie]), [0, 0, 0, '']);
  });
});

import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { names, open, type Browser } from '../testing/browsers.ts';
import { EXIT, World } from '../testing/world.ts';

const nothingLeft = (b: Browser) => b.run(async () => ({ databases: (await indexedDB.databases()).map((d) => d.name), local: Object.keys(localStorage), session: Object.keys(sessionStorage), cookies: document.cookie }));
const EMPTY = { databases: [], local: [], session: [], cookies: '' };
const codeOn = (b: Browser) => b.run(() => document.querySelector('[data-code]')!.textContent) as Promise<string>;

void describe('The practice line', () => {
  // A clean world for each test, so that one browser never sees what the other did.
  let w: World; beforeEach(async () => { w = await World.start(); await w.site(); }); afterEach(() => w.stop());
  for (const name of names) void it(`${name}: practice line from start to finish, then a claim from a clean browser with the code alone`, async () => {
    let b = await open(name, { width: 360 }); let code = '';
    try {
      await w.visit(b, '/tip?line=practice'); await b.press('Open a private line'); await b.fill('What do you know?', 'The night shift account downloaded it.'); await b.fill('Keep this part locked until I claim (optional).', 'Ticket 4471 has the log.');
      await b.see(`Private line open. Websites now see ${EXIT}, not your address.`); await b.press('Seal my tip'); await b.see('Write this down. It is the only way to get paid.'); code = await codeOn(b);
      assert.match(code, /^([0-9A-Z]{4}-){6}[0-9A-Z]{4}$/); assert.equal(w.asked.filter((a) => a.url.endsWith('/v1/tip')).length, 0, 'nothing may be sent before the code is confirmed');
      await b.fill('Type the last 4 characters', code.slice(-4)); await b.press('Send my sealed tip'); await b.see('Your sealed tip is on BNB Chain.'); await b.see('Harbour Exchange approved your tip.', 30_000); await b.see('The night shift account downloaded it.');
      await b.see('It is still shut, and the company can’t open it.'); assert.deepEqual(await nothingLeft(b), EMPTY);
    } finally { await b.close(); }
    b = await open(name, { width: 360 });
    try {
      await w.visit(b, '/claim?line=practice'); await b.press('Open a private line'); await b.fill('Enter your callback code', code.toLowerCase().replaceAll('-', ' ')); await b.see('Private line open.'); await b.press('Check my code'); await b.see('You’re approved: 5.00 Practice USDT.');
      await b.press('I don’t have one. Use a practice address'); await b.press('Get a quote'); await b.see('NEAR has no test network'); await b.tick('I’m not in a restricted country or on a sanctions list. I understand payments can’t be reversed.'); await b.press('Get paid');
      await b.see('Released by the contract', 30_000); await b.see('Ticket 4471 has the log.'); await b.press('Finish'); await b.see('Done. You can close this page. Nothing was saved here.'); await b.see('The private line is closed. Nothing was saved here.'); assert.deepEqual(await nothingLeft(b), EMPTY);
    } finally { await b.close(); }
    const s = await w.status(97, code); assert.equal(s.case.state, 3); assert.equal(s.case.approvedTip, s.tipId);
  });
});

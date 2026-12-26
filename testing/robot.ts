// A robot browser that takes the live practice line from start to finish: seal a tip, get approved, then claim from a clean browser with only the code.
// nym: 'real' uses the Nym network, like a visitor. 'stand-in' swaps Nym's worker for ours and sends each request directly from this computer. That checks the live site and API, and proves nothing about Nym.
import { readFileSync } from 'node:fs';
import { chromium, type BrowserContext, type Page } from 'playwright';

export type Mode = 'real' | 'stand-in';
export type Call = { flow: string; ms: number; ok: boolean };
export type Run = { finished: boolean; seconds: number; opened: number[]; approvedAfter: number; calls: Call[]; outside: string; left: string[]; why?: string };
const worker = Buffer.from(`/* rollup-plugin-web-worker-loader */\n${readFileSync('testing/nym-stand-in.js', 'utf8')}`).toString('base64'), swapped = new Map<string, string>();
const TERMS = 'I’m not in a restricted country or on a sanctions list. I understand payments can’t be reversed.', secs = (from: number) => Math.round((performance.now() - from) / 100) / 10;

async function clean(mode: Mode) {
  const b = await chromium.launch(process.env.HTTPS_PROXY ? { proxy: { server: process.env.HTTPS_PROXY } } : {}), ctx = await b.newContext({ viewport: { width: 390, height: 844 } }), page = await ctx.newPage(); page.setDefaultTimeout(240_000);
  if (mode === 'stand-in') await playNym(ctx, page); return { b, page };
}
async function playNym(ctx: BrowserContext, page: Page) {
  await ctx.route('**/_next/static/**/*.js', async (r) => { const at = r.request().url(); let t = swapped.get(at); if (t === undefined) { const a = await r.fetch(); t = await a.text(); const i = t.length > 5e6 ? t.indexOf('Lyogcm9sbHVw') : -1; if (i >= 0) { let j = i; while (/[A-Za-z0-9+/=]/.test(t[j]!)) j++; t = t.slice(0, i) + worker + t.slice(j); } swapped.set(at, t); } await r.fulfill({ body: t, contentType: 'application/javascript' }); });
  await page.exposeFunction('__play', async (q: { id?: string; opening?: unknown; url?: string; init?: RequestInit }) => { if (q.opening) return { answer: q.id, plan: {} }; try { const r = await fetch(q.url!, { method: q.init?.method, body: q.init?.body, headers: q.init?.body ? { 'content-type': 'application/json' } : {} }); return { answer: q.id, status: r.status, body: await r.text() }; } catch { return { answer: q.id, lost: true }; } });
  await page.addInitScript(() => { const c = new BroadcastChannel('offrecord-test'); c.onmessage = async ({ data }) => { if (data.id) c.postMessage(await (window as any).__play(data)); }; });
}
const press = (p: Page, words: string) => p.getByRole('button', { name: words, exact: true }).click(), see = (p: Page, words: string, timeout = 240_000) => p.getByText(words).filter({ visible: true }).first().waitFor({ timeout });
const timings = (p: Page) => p.evaluate(() => performance.getEntriesByType('measure').filter((m) => m.name.startsWith('offrecord:')).map((m) => { const [, flow, bad] = m.name.split(':'); return { flow: flow!, ms: Math.round(m.duration), ok: !bad }; }));
const storage = (p: Page) => p.evaluate(async () => [...(await indexedDB.databases()).map((d) => `database ${d.name}`), ...Object.keys(localStorage), ...Object.keys(sessionStorage), ...(document.cookie ? ['cookie'] : [])]);

export async function practiceRun(site: string, mode: Mode): Promise<Run> {
  const from = performance.now(), run: Run = { finished: false, seconds: 0, opened: [], approvedAfter: 0, calls: [], outside: '', left: [] }; let now = await clean(mode);
  const line = async (path: string) => { await now.page.goto(site + path); const at = performance.now(); await press(now.page, 'Open a private line'); return async () => { await Promise.race([see(now.page, 'Private line open.'), see(now.page, 'The private line did not open.').then(() => { throw new Error('the private line did not open'); })]); run.opened.push(secs(at)); }; };
  const done = async () => { run.calls.push(...(await timings(now.page).catch(() => []))); await now.b.close(); };
  try {
    let open = await line('/tip?line=practice'), p = now.page; await p.getByLabel('What do you know?').fill('The night shift account downloaded it.'); await p.getByLabel('Keep this part locked until I claim (optional).').fill('Ticket 4471 has the log.'); await open();
    run.outside = (await p.getByText(/Websites now see [\d.]+/).first().innerText({ timeout: 40_000 }).catch(() => '')).match(/see ([\d.]+?)\.?,/)?.[1] ?? ''; await press(p, 'Seal my tip'); await see(p, 'Write this down.'); const code = await p.locator('[data-code]').innerText();
    await p.getByLabel('Type the last 4 characters').fill(code.slice(-4)); await press(p, 'Send my sealed tip'); await see(p, 'Your sealed tip is on BNB Chain.'); const landed = performance.now(); await see(p, 'Harbour Exchange approved your tip.'); run.approvedAfter = secs(landed); await done();
    now = await clean(mode); open = await line('/claim?line=practice'); p = now.page; await p.getByLabel('Enter your callback code').fill(code); await open(); await press(p, 'Check my code'); await see(p, 'You’re approved:'); await press(p, 'I don’t have one. Use a practice address'); await press(p, 'Get a quote'); await see(p, 'NEAR has no test network');
    await p.getByLabel(TERMS).check(); await press(p, 'Get paid'); await see(p, 'Released by the contract'); await see(p, 'Ticket 4471 has the log.'); const calls = await timings(p); await press(p, 'Finish'); await see(p, 'The private line is closed. Nothing was saved here.'); run.left = await storage(p); run.calls.push(...calls); await now.b.close(); run.finished = true;
  } catch (e) { run.why = String((e as Error).message).split('\n')[0]!.replace(/([0-9A-Z]{4}-){6}[0-9A-Z]{4}/g, '(code)'); await done().catch(() => {}); }
  run.seconds = secs(from); return run;
}

// One small way to drive a browser, so the same test runs in each. Playwright drives Chromium and WebKit. WebKit is the nearest we can get to an iPhone.
import { chromium, webkit } from 'playwright';
export interface Browser {
  name: string; playing?: symbol; go(url: string): Promise<unknown>; run(f: Function, ...args: unknown[]): Promise<unknown>;
  /** By what the person sees: the button's words, or the field's label. */
  press(words: string): Promise<void>; fill(label: string, text: string): Promise<void>; tick(label: string): Promise<void>;
  /** Waits until these words can be read on the page. */
  see(words: string, ms?: number): Promise<void>; text(): Promise<string>; shot(file: string): Promise<unknown>; key(name: string): Promise<void>; tap(selector: string): Promise<void>; close(): Promise<void>;
  /** Runs this in the page until it gives something, and returns that. */
  wait(f: Function, ...args: unknown[]): Promise<unknown>;
  /** Answers everything the page itself sends to another site, once its policy has let it out. */
  outside(answer: (a: { url: string; init: { method?: string; body?: string } }) => Promise<{ status: number; body: string }>): Promise<unknown>;
}
export type Shape = { width?: number; still?: boolean; noScript?: boolean };
const kinds = { chromium, webkit };
/** Which browsers to use: BROWSERS=chromium,webkit. Both, unless told otherwise. BROWSER_DRIVER can name another file with an "open" function, for a machine where Playwright's WebKit can't be installed. */
export const names = (process.env.BROWSERS ?? 'chromium,webkit').split(',').filter(Boolean);
const other = process.env.BROWSER_DRIVER ? ((await import(process.env.BROWSER_DRIVER)) as { open(name: string, s: Shape): Promise<Browser | undefined> }) : undefined;

/** A clean browser with nothing in it. */
export async function open(name: string, s: Shape = {}): Promise<Browser> {
  const theirs = await other?.open(name, s); if (theirs) return theirs;
  const b = await kinds[name as keyof typeof kinds].launch(), ctx = await b.newContext({ viewport: { width: s.width ?? 1280, height: 900 }, reducedMotion: s.still ? 'reduce' : 'no-preference', javaScriptEnabled: !s.noScript }), page = await ctx.newPage(); page.setDefaultTimeout(20_000);
  const mine: Browser = {
    name, wait: (f, ...args) => until(() => mine.run(f, ...args)), go: (url) => page.goto(url, { waitUntil: 'load' }), run: (f, ...args) => page.evaluate(`((__name) => (${f})(...${JSON.stringify(args)}))((f) => f)`),
    press: (words) => page.getByRole('button', { name: words, exact: true }).click(), fill: (label, text) => page.getByLabel(label).fill(text), tick: (label) => page.getByLabel(label).check(),
    outside: (answer) => ctx.route((u) => u.protocol !== 'blob:' && u.hostname !== '127.0.0.1', async (r) => { const q = r.request(), a = await answer({ url: q.url(), init: { method: q.method(), body: q.postData() ?? undefined } }); await r.fulfill({ status: a.status, body: a.body, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' } }); }),
    see: async (words, ms = 20_000) => { await page.getByText(words).filter({ visible: true }).first().waitFor({ timeout: ms }); }, text: () => page.locator('body').innerText(), shot: (path) => page.screenshot({ path, fullPage: true }), key: (k) => page.keyboard.press(k), tap: (s) => page.locator(s).first().click(), close: () => { mine.playing = undefined; return b.close(); },
  };
  return mine;
}
/** For a driver of its own: asks again until there is an answer. */
export const until = async (ask: () => Promise<unknown>, ms = 20_000) => { for (const end = Date.now() + ms; Date.now() < end; await new Promise((r) => setTimeout(r, 100))) { const v = await ask(); if (v) return v; } throw new Error('It never came.'); };

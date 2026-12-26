// One small way to drive a browser, so the same test runs in each. Playwright drives Chromium and WebKit. WebKit is the nearest we can get to an iPhone.
import { chromium, webkit } from 'playwright';
export interface Browser {
  name: string; playing?: symbol; go(url: string): Promise<unknown>; run(f: Function, ...args: unknown[]): Promise<unknown>;
  /** By what the person sees: the button's words, or the field's label. */
  press(words: string): Promise<void>; fill(label: string, text: string): Promise<void>; tick(label: string): Promise<void>;
  /** Waits until these words can be read on the page. */
  see(words: string, ms?: number): Promise<void>; text(): Promise<string>; key(name: string): Promise<void>; close(): Promise<void>;
}
export type Shape = { width?: number; still?: boolean; noScript?: boolean };
const kinds = { chromium, webkit };
/** Which browsers to use: BROWSERS=chromium,webkit. Both, unless told otherwise. BROWSER_DRIVER can name another file with an "open" function, for a machine where Playwright's WebKit can't be installed. */
export const names = (process.env.BROWSERS ?? 'chromium,webkit').split(',').filter(Boolean);
const other = process.env.BROWSER_DRIVER ? ((await import(process.env.BROWSER_DRIVER)) as { open(name: string, s: Shape): Promise<Browser | undefined> }) : undefined;

/** A clean browser with nothing in it. */
export async function open(name: string, s: Shape = {}): Promise<Browser> {
  const theirs = await other?.open(name, s); if (theirs) return theirs;
  const b = await kinds[name as keyof typeof kinds].launch(), page = await (await b.newContext({ viewport: { width: s.width ?? 1280, height: 900 }, reducedMotion: s.still ? 'reduce' : 'no-preference', javaScriptEnabled: !s.noScript })).newPage(); page.setDefaultTimeout(20_000);
  const mine: Browser = {
    name, go: (url) => page.goto(url, { waitUntil: 'load' }), run: (f, ...args) => page.evaluate(`(${f})(...${JSON.stringify(args)})`),
    press: (words) => page.getByRole('button', { name: words, exact: true }).click(), fill: (label, text) => page.getByLabel(label).fill(text), tick: (label) => page.getByLabel(label).check(),
    see: async (words, ms = 20_000) => { await page.getByText(words).filter({ visible: true }).first().waitFor({ timeout: ms }); }, text: () => page.locator('body').innerText(), key: (k) => page.keyboard.press(k), close: () => { mine.playing = undefined; return b.close(); },
  };
  return mine;
}

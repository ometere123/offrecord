// npm run report: measures the real Nym network, and writes docs/ROUTING.md with its data file docs/evidence/routing.json.
// It takes the live practice line 10 times over Nym and 10 times directly, and times every request. Free, on the test network. Leave it alone for about 40 minutes.
// Run it on a normal home connection. Failures are saved too.
//   RUNS=3 npm run report        Fewer runs, for a quick look. It saves nothing under 10.
//   DEVICE="Laptop, Chrome"      What to call this computer in the report.
// Addresses are cut short before they are shown or saved. No tip, code or key is ever written down.
import { readFileSync, writeFileSync } from 'node:fs';
import { platform } from 'node:os';
import { chromium } from 'playwright';
import type { Routing } from '../src/saved.ts';
import { API_ORIGIN, ECHO_ORIGIN, SITE } from '../src/settings.ts';
import { goAround } from '../testing/go-around.ts';
import { practiceRun, type Mode, type Run } from '../testing/robot.ts';

const FILE = 'docs/evidence/routing.json', count = Number(process.env.RUNS ?? 10), device = process.env.DEVICE ?? `${{ darwin: 'Mac', win32: 'Windows laptop', linux: 'Linux computer' }[platform() as string] ?? 'Computer'}, robot Chromium`;
import { complete, mask, samples, stats } from './measurements.ts';
const FOUR = [['Read a case', 'readCase'], ['Send a tip', 'sendTip'], ['Check a code', 'checkCode'], ['Get a quote', 'quote']] as const;

// 1. Every way around Nym, from both pages, on the live site.
const b = await chromium.launch(process.env.HTTPS_PROXY ? { proxy: { server: process.env.HTTPS_PROXY } } : {}), page = await b.newPage(), blocked: Record<string, string> = {};
for (const path of ['/tip', '/claim']) { await page.goto(SITE + path); const r = await page.evaluate<Awaited<ReturnType<typeof goAround>>, string>(`((__name) => (${goAround})(${JSON.stringify(API_ORIGIN)}))((f) => f)` as never, API_ORIGIN); for (const [how, what] of Object.entries(r.out)) blocked[`${path}, ${how}`] = what; } await b.close();
console.log('Direct calls:', Object.values(blocked).every((v) => v === 'refused') ? `all ${Object.keys(blocked).length} refused` : blocked);
if (!Number.isInteger(count) || count < 1) throw new Error('RUNS must be a positive integer');
if (process.env.ONLY === 'blocked') process.exit(0);

// 2. The same live flows, over Nym and then directly.
const all: Record<Mode, Run[]> = { real: [], 'stand-in': [] };
for (const mode of ['real', 'stand-in'] as const) for (let i = 1; i <= count; i++) { const r = await practiceRun(SITE, mode); all[mode].push(r); console.log(`${mode === 'real' ? 'Over Nym' : 'Directly'}, run ${i} of ${count}: ${r.finished ? 'finished' : `stopped, ${r.why}`} in ${r.seconds} s. Lines opened in ${r.opened.join(' s and ') || '-'} s.`); }
const direct = await fetch(ECHO_ORIGIN).then(r => r.ok ? r.text() : '').catch(() => '');
const nym = all.real, outside = { nym: mask(nym.find(r => r.outside)?.outside ?? ''), direct: mask(direct.trim()) };
const speeds = FOUR.map(([flow, f]) => ({flow, nym: samples(nym, f), direct: samples(all['stand-in'], f)}));
console.table(speeds.map(s => ({flow:s.flow, nym:s.nym.middle, direct:s.direct.middle, nymFailures:s.nym.failed, directFailures:s.direct.failed})));
if (!complete(speeds) || Object.values(outside).includes('no answer') || outside.nym === outside.direct ||
    !Object.keys(blocked).length || Object.values(blocked).some(v => v !== 'refused') ||
    ![nym, all['stand-in']].every(group => group.some(r => r.finished))) {
  console.error('Not saved. Require distinct masked echo addresses, refused direct calls, completed journeys and ten successful first attempts per flow on each route.');
  process.exit(1);
}
const run = { date: new Date().toISOString(), device, outside, opened: stats(nym.flatMap(r => r.opened), nym.filter(r => /did not open/.test(r.why ?? '')).length), finished: `${nym.filter(r => r.finished).length} of ${count}`, speeds, blocked };
const saved = JSON.parse(readFileSync(FILE, 'utf8')) as { runs: Routing[] }; writeFileSync(FILE, JSON.stringify({ runs: [...saved.runs.filter((r) => r.device !== device), run] }, null, 2) + '\n'); await import('./documents.ts').then((d) => d.writeDocuments()); console.log(`Saved in ${FILE} and docs/ROUTING.md.`);

// npm test. Compiles the contract, builds the site for the tests, and runs every test file side by side.
//   npm test                        Everything, in Chromium and WebKit
//   npm test -- tip claim           Only these files
//   BROWSERS=chromium npm test      One browser
//   SAVE=1 npm test                 Also saves the result for the Proof page
import { spawn, spawnSync } from 'node:child_process';
import { readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { availableParallelism, tmpdir } from 'node:os';
import { join } from 'node:path';

const chosen = process.argv.slice(2), files = readdirSync('test').filter((f) => f.endsWith('.ts') && (!chosen.length || chosen.some((c) => f === `${c}.ts` || f.startsWith(`${c}-`)))).map((f) => `test/${f}`), report = join(tmpdir(), `offrecord-tests-${process.pid}.xml`), began = Date.now();
const site = { ...process.env, NEXT_TELEMETRY_DISABLED: '1', TEST_DIST: '.next-test', NEXT_PUBLIC_CHAIN: '56', NEXT_PUBLIC_CONTRACT_56: '0x56000000000000000000000000000000000000f1' }; // That contract exists only in the simulation.
const step = (what: string, args: string[], env = process.env) => { console.log(what); const r = spawnSync(process.execPath, args, { env, encoding: 'utf8' }); if (r.status) { console.error(r.stdout, r.stderr); process.exit(1); } };
if (process.env.BUILT !== '1') { step('Compiling the contract…', ['node_modules/hardhat/dist/src/cli.js', 'build']); step('Building the site…', ['node_modules/next/dist/bin/next', 'build'], site); }
const run = spawn(process.execPath, ['--test', `--test-concurrency=${Math.max(1, Math.min(4, availableParallelism() - 1))}`, '--test-reporter=spec', '--test-reporter-destination=stdout', '--test-reporter=junit', `--test-reporter-destination=${report}`, ...files], { stdio: 'inherit' });
run.on('exit', async (code) => {
  const xml = readFileSync(report, 'utf8'), once = (s: string) => s.replace(/&(quot|apos|amp|lt|gt|#\d+);/g, (_, n: string) => ({ quot: '"', apos: '’', amp: '&', lt: '<', gt: '>' })[n] ?? String.fromCodePoint(Number(n.slice(1)))), plain = (s: string) => once(once(s)), groups = new Map<string, string[]>(); let passed = 0, failed = 0; rmSync(report);
  for (const [, group, body] of xml.matchAll(/<testsuite name="([^"]*)"[^>]*>([\s\S]*?)<\/testsuite>/g)) for (const [, test, end] of body!.matchAll(/<testcase name="([^"]*)"[^>]*?(\/>|>[\s\S]*?<\/testcase>)/g)) { if (/<failure/.test(end!)) failed++; else passed++; const g = plain(group!); groups.set(g, [...(groups.get(g) ?? []), plain(test!)]); }
  console.log(`${passed} passed, ${failed} failed, in ${Math.round((Date.now() - began) / 1000)} seconds.`);
  if (process.env.SAVE === '1' && !chosen.length && !code) { writeFileSync('docs/evidence/tests.json', JSON.stringify({ ran: new Date().toISOString(), passed, failed, browsers: (process.env.BROWSER_NAMES ?? 'Chromium,WebKit').split(','), list: [...groups].map(([group, tests]) => ({ group, tests })) }, null, 2) + '\n'); await import('./documents.ts').then((d) => d.writeDocuments()); console.log('Saved in docs/evidence/tests.json.'); }
  process.exit(code ?? 1);
});

// npm run practice: a robot browser takes the live practice line, three times in a row. Free, on the test network.
//   RUNS=1 npm run practice           Another number of runs
//   NYM=stand-in npm run practice     For a computer that can't reach Nym. It checks the live site and API, and proves nothing about Nym.
// It saves times and results in docs/evidence/practice.json. It never saves or prints a code or a tip.
import { readFileSync, writeFileSync } from 'node:fs';
import { SITE } from '../src/settings.ts';
import { practiceRun, type Mode } from '../testing/robot.ts';

const FILE = 'docs/evidence/practice.json', site = (process.env.SITE ?? SITE).replace(/\/+$/, ''), nym: Mode = process.env.NYM === 'stand-in' ? 'stand-in' : 'real', count = Number(process.env.RUNS ?? 3), runs = [];
console.log(`${count} runs on ${site}, ${nym === 'real' ? 'over the real Nym network' : 'with a stand-in for Nym, so this says nothing about Nym'}.`);
for (let i = 1; i <= count; i++) { const r = await practiceRun(site, nym); console.log(`Run ${i}: ${r.finished ? 'finished' : `STOPPED, ${r.why}`} in ${r.seconds} s. Lines opened in ${r.opened.join(' s and ')} s. Approved ${r.approvedAfter} s after the tip landed. Left in storage: ${r.left.length ? r.left.join(', ') : 'nothing'}.`); runs.push({ finished: r.finished, seconds: r.seconds, opened: r.opened, approvedAfter: r.approvedAfter, left: r.left.length }); }
const good = runs.every((r) => r.finished && r.seconds < 300 && !r.left); console.log(good ? 'All finished in under 5 minutes, with nothing left behind.' : 'NOT all of them passed.');
if (site === SITE) { const all = JSON.parse(readFileSync(FILE, 'utf8')) as Record<string, unknown>; all[nym] = { ran: new Date().toISOString(), runs }; writeFileSync(FILE, JSON.stringify(all, null, 2) + '\n'); await import('./documents.ts').then((d) => d.writeDocuments()); }
process.exit(good ? 0 : 1);

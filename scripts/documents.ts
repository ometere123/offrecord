// Writes JUDGES.md, THREAT-MODEL.md, docs/EVIDENCE.md and docs/ROUTING.md from the same saved files and tables as the site, so the two can't disagree. A test checks that they are up to date.
// Usage: node scripts/documents.ts
import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { LIMITS, THREATS, WHO } from '../src/facts.ts';
import { DIRECT, FLOWS } from '../src/net/flows.ts';
import { cases, deployed, devices, gate1, ORDINARY, PRIVATE, ROBOT, robotWords, ROUTES, savedDay, TESTS, trace, WAITING, type Payout } from '../src/saved.ts';
import { NETWORKS, SITE } from '../src/settings.ts';
import { PATHS, TRACKS } from '../src/tracks.ts';

const row = (c: readonly string[]) => `| ${c.map((x) => x.replaceAll('|', '\\|').replaceAll('\n', ' ')).join(' | ')} |`;
const table = (head: readonly string[], rows: readonly (readonly string[])[]) => [row(head), row(head.map(() => '---')), ...rows.map(row)].join('\n');
const on = NETWORKS[97], page = (contract: string) => `${on.explorer}/address/${contract}`, source = (contract: string) => `https://repo.sourcify.dev/97/${contract}`;
const link = (name: string, to: string) => `[${name}](${to.startsWith('code:') ? to.slice(5) : to.startsWith('/') ? SITE + to : to})`;
const host = (h: readonly string[]) => [...new Set(h.map((x) => new URL(x).hostname))].join(', ');
const MADE = '<!-- Written by scripts/documents.ts from the saved files. Change those, not this. -->\n';
const byHand = ['The practice line on the live site, from start to finish, over the real Nym network. The owner ran it by hand on their own devices. A time that nobody measured is not shown.', table(['Device', 'Date', 'Line opened after', 'Result'], devices.runs.map((r) => [r.device, savedDay(r.date), r.opened, r.result]))];
const doc = (...parts: string[]) => `${parts.join('\n\n')}\n`;
const speed = (s: { runs: number; failed: number; middle: number; worst: number } | null) => (s ? `${s.middle} s, worst ${s.worst} s, ${s.failed} of ${s.runs} failed` : 'Not measured');
const paid = (name: string, p: Payout | null) => (p ? [name, `${p.reward} USDT`, `[Locked](${NETWORKS[56].explorer}/tx/${p.opened}), [approved](${NETWORKS[56].explorer}/tx/${p.approved}), [released](${NETWORKS[56].explorer}/tx/${p.released})${p.zcash ? `, [Zcash](https://mainnet.zcashexplorer.app/transactions/${p.zcash})` : ''}`, savedDay(p.date)] : [name, WAITING, '', '']);

export const DOCS: Record<string, string> = {
  'JUDGES.md': doc('# For judges', MADE + 'Companies pay rewards for tips, but collecting one means giving a name. Offrecord locks the reward in public, takes the tip sealed, and pays it out as private ZEC.', `The same page, live: ${SITE}/judges`,
    table(['Time', 'What to do', 'Start here'], PATHS.map((p) => [p.time, p.does.join(' '), link(p.button, p.to)])),
    '```\nnpm ci\nnpx playwright install --with-deps chromium webkit\nnpm test\n```',
    ...TRACKS.flatMap((t) => [`## ${t.name}`, `*${t.lead}*`, table(['Judged on', 'What we did', 'Check it'], t.rows.map((r) => [r.on, r.did + (r.waits ? ` **Still to come: ${r.waits}.**` : ''), link(r.link, r.to)]))]),
    '## What is real', `The contract, the sealing and the private line are real, on a public test network. The swap to ZEC is simulated there, because NEAR has no test network. No payout with real money has happened${PRIVATE ? ' except the ones in [docs/EVIDENCE.md](docs/EVIDENCE.md)' : ' yet'}. The full list is on ${link('Proof', '/proof#real')}.`),
  'THREAT-MODEL.md': doc('# Threat model', MADE + 'What Offrecord protects, from whom, and what is left. The site shows the same tables on [Proof](' + SITE + '/proof#threats).', table(THREATS.head, THREATS.rows), '## Who can see what', table(WHO.head, WHO.rows), WHO.note,
    '## What our server keeps', 'The next transaction number, used stamps for two days, daily totals, the last block searched for payouts, and the public address and transaction of each payout. After a refund, also the address NEAR gave for the last new quote, and how often we sent that code money for gas. For one hour it also keeps when a tip asked for a quote, and the one-time address NEAR gave. It keeps no tip, no code, no ZEC address and no internet address. It reads no header, and its request logs are off.',
    '## What it does not protect against', LIMITS.map(([t, d]) => `- **${t}** ${d}`).join('\n')),
  'docs/EVIDENCE.md': doc('# Evidence', MADE + 'Transaction links, amounts and dates. No tips, codes, keys, signatures or tipsters’ addresses are ever saved here.', '## Payouts with real money, on BNB Chain', table(['Payout', 'Amount', 'Transactions', 'Date'], [paid('Case 1, the ordinary way', ORDINARY), paid('Case 2, through Offrecord', PRIVATE)]),
    '## Contracts, on ' + on.name, table(['Contract', 'Address', 'Source code'], [['Offrecord', `[${deployed.offrecord.address}](${page(deployed.offrecord.address)})`, `[Verified on Sourcify](${source(deployed.offrecord.address)})`], ['Practice USDT', `[${deployed.practiceUsdt.address}](${page(deployed.practiceUsdt.address)})`, `[Verified on Sourcify](${source(deployed.practiceUsdt.address)})`]]),
    '## Cases on the test network', table(['Case', 'Reward', 'What it is for', 'Transactions'], cases.cases.map((c) => [String(c.case), c.reward, c.about, Object.entries(c.transactions).map(([n, u]) => `[${n}](${u})`).join(', ')])),
    '## Try to steal it', `Six attacks on the contract above, as free test calls, on ${savedDay(trace.attacks.asked)}. The Trace page runs them again in your browser.`, table(['Attack', 'The answer'], Object.entries(trace.attacks.answers).map(([k, v]) => [k, `\`${v}\``])),
    '## Two swaps that NEAR was asked about', `Both quotes are real, and neither was ever paid. Asked without a key on ${savedDay(trace.near.asked)}.`, table(['Swap', 'NEAR’s public page'], [['Ordinary', `Found, \`${trace.near.ordinary.word}\``], ['Private', trace.near.private.word]]),
    '## Tests', TESTS.ran ? `${TESTS.passed} passed and ${TESTS.failed} failed on ${savedDay(TESTS.ran)}, in ${TESTS.browsers!.join(' and ')}. ${TESTS.commit ? 'Tested revision ' + TESTS.commit : 'Historical run. Revision unknown.'}\n\n${TESTS.list!.map((g) => `**${g.group}**\n${g.tests.map((t) => `- ${t}`).join('\n')}`).join('\n\n')}` : 'No full run has been saved yet.',
    '## The live practice line on real devices', ...byHand,
    '## A robot on the live practice line', table(['Way', 'Result'], [['Over the real Nym network', robotWords(ROBOT.real)], ['With a stand-in for Nym, so it checks our site and API but says nothing about Nym', robotWords(ROBOT['stand-in'])]])),
  'docs/ROUTING.md': doc('# Routing report', MADE + 'Everything a tipster’s page sends, the way it goes, and why. Nothing here is a promise about any network we don’t run.', '## Through Nym', table(['What the page does', 'To', 'What that server learns'], Object.values(FLOWS).map((f) => [f.does, host(f.hosts), f.tells])),
    '## Direct connections that remain', 'The page load is one of them. It happens before any private line exists, so the page warns about it.', table(['What happens', 'To', 'Why'], DIRECT.map((d) => [d.does, d.to, d.why])),
    '## Blocked attempts', 'In a real browser, both `/tip` and `/claim` refuse a direct `fetch`, `XMLHttpRequest`, beacon, image, `EventSource`, `WebSocket`, iframe, script, style sheet, form and WebRTC. The test is in `test/tip.ts`. Safari’s engine will still make a direct `https:` call to port 9001 if a script asks for one, and none of our servers use that port. The leak guard refuses it before the browser is asked.',
    '## Runs over the real Nym network', ...byHand, `Before the site was finished, only the line itself was tested, on a test page. This was Gate 1, ${savedDay(gate1.date)}, on the owner’s own devices. The runs that failed are here too.`, table(['Device', 'Line opened after', 'Through Nym', 'Direct calls'], gate1.runs.map((r) => [r.device, r.opened, r.through, r.direct])),
    '## Speed, with Nym and without', 'On the test network a quote is simulated, so NEAR’s own time is not in “Get a quote”. Each flow uses its first attempt per journey. Missing attempts count as failures. Times show the median and worst successful attempt.', ...(ROUTES.length ? ROUTES.map((r) => `**${r.device}, ${savedDay(r.date)}.** The line opened in ${r.opened.middle} s, worst ${r.opened.worst} s. ${r.opened.failed} of ${r.opened.runs} did not open. ${r.finished} practice runs finished. An outside service saw \`${r.outside.nym}\` with Nym and \`${r.outside.direct}\` without.\n\n${table(['Flow', 'Through Nym', 'Direct'], r.speeds.map((s) => [s.flow, speed(s.nym), speed(s.direct)]))}`) : ['**Not measured yet.** `npm run report` measures four flows, at least 10 times each, over the real Nym network. The computer that builds this site can’t reach Nym, so these runs wait for the owner’s own laptop. No number is shown before that.'])),
};
export const writeDocuments = () => { for (const [f, t] of Object.entries(DOCS)) writeFileSync(f, t); };
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) { writeDocuments(); console.log(`Wrote ${Object.keys(DOCS).join(', ')}.`); }

// Rules about the code itself: there is one doorway, it has a list, and the documents say what the site says.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { FLOWS, mayReach, type Flow } from '../src/net/flows.ts';
import { API_ORIGIN, COMPARE_ZEC, mayPay, NETWORKS, PRACTICE_ZEC } from '../src/settings.ts';
import { wordFor } from '../src/words.ts';
import { DOCS } from '../scripts/documents.ts';

const files = (dir: string): string[] => readdirSync(dir).flatMap((f) => { const p = join(dir, f); return statSync(p).isDirectory() ? files(p) : /\.tsx?$/.test(p) ? [p] : []; });
const text = (f: string) => readFileSync(f, 'utf8'), code = (f: string) => text(f).replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[\s;{}])\/\/.*$/gm, '$1');
const src = files('src');
/** Everything a file pulls in, directly or not. */
function reach(from: string[]): Set<string> { const seen = new Set<string>(), todo = [...from]; while (todo.length) { const f = todo.pop()!; if (seen.has(f)) continue; seen.add(f); for (const [, , to] of code(f).matchAll(/(from|import\()\s*'(\.{1,2}\/[^']+)'/g)) { const p = join(f, '..', to!), hit = [p, `${p}.ts`, `${p}.tsx`].find((x) => src.includes(x)); if (hit) todo.push(hit); } } return seen; }

void describe('The doorway', () => {
  const CALLS = /\b(fetch|XMLHttpRequest|WebSocket|EventSource|sendBeacon|RTCPeerConnection|importScripts)\b\s*\(|new\s+(XMLHttpRequest|WebSocket|EventSource|RTCPeerConnection|Image)\b|mix-fetch/;
  void it('no other file that a tipster’s page can load calls the network', () => {
    const pages = src.filter((f) => f.startsWith('src/app/(private)/')); assert.ok(pages.length > 5); const loaded = reach(pages); assert.ok(loaded.has('src/net/net.ts') && loaded.has('src/net/calls.ts')); assert.ok(!loaded.has('src/net/direct.ts'), 'a tipster’s page can load the direct connections');
    assert.deepEqual([...loaded].filter((f) => CALLS.test(code(f)) && f !== 'src/net/cases.ts'), ['src/net/net.ts']); // cases.ts runs on our host, before the page is sent. It says so, and the build stops if a browser would get it:
    assert.match(text('src/net/cases.ts'), /import 'server-only'/);
  });
  void it('in the whole site, nothing else calls the network but the two public pages’ own file, our API and the case list', () => { assert.deepEqual(src.filter((f) => CALLS.test(code(f)) && !f.startsWith('src/server/')).sort(), ['src/net/cases.ts', 'src/net/direct.ts', 'src/net/net.ts']); });
  void it('every flow refuses a host that is not on its list, plain http, another port and a look-alike', () => {
    const all = [...new Set(Object.values(FLOWS).flatMap((f) => f.hosts as readonly string[]))]; assert.ok(all.length >= 6);
    for (const flow of Object.keys(FLOWS) as Flow[]) { const ok = FLOWS[flow].hosts as readonly string[]; for (const h of ok) mayReach(flow, `${h}/x`); for (const h of [...all.filter((x) => !ok.includes(x)), 'https://example.com', ok[0]!.replace('https:', 'http:'), `${ok[0]}:8443`, `${ok[0]}.example.com`, ok[0]!.replace('https://', 'https://user@')]) assert.throws(() => mayReach(flow, `${h}/x`), /Doorway/, `${flow} to ${h}`); }
    assert.throws(() => mayReach('toString' as Flow, `${API_ORIGIN}/x`), /Doorway/);
  });
  void it('the desk’s sample can’t sign, send or save: it loads nothing but React and the invented case', () => {
    const file = 'src/app/(public)/desk/sample.tsx', c = code(file); assert.deepEqual([...reach([file])], [file, 'src/practice-case.ts']); assert.deepEqual([...c.matchAll(/from '([^.'][^']*)'/g)].map((m) => m[1]), ['react']);
    assert.doesNotMatch(c + code('src/practice-case.ts'), /import\(|\b(require|window|document|navigator|globalThis|self|ethereum|localStorage|sessionStorage|indexedDB|cookie|cookieStore|caches|location|history|useEffect)\b/);
  });
  void it('the strict policy never lets a page call its own site, our API or a normal port, and never allows inline code', () => { const p = code('src/proxy.ts'), connect = /connect-src ([^;`'"]*)/.exec(p)![1]!; assert.doesNotMatch(connect, /self|workers\.dev|bnbchain|443/); assert.doesNotMatch(p, /unsafe-inline/); assert.match(p, /wss:\/\/\*:9001/); });
});

void describe('What the pages may say', () => {
  void it('"Released", "Swapped" and "Refunded" need proof, and silence is "Still checking"', () => {
    const e = { released: { payTo: '0x0' as const }, near: '', zcash: '', back: false };
    for (const [change, word] of [[{ released: undefined, near: 'SUCCESS', zcash: 'ab' }, 'Still checking'], [{}, 'Still checking'], [{ near: 'UNKNOWN' }, 'Still checking'], [{ near: 'CHECKING' }, 'Still checking'], [{ near: 'PROCESSING' }, 'Swapping'], [{ near: 'SUCCESS' }, 'Swapping'], [{ near: 'SUCCESS', zcash: 'ab' }, 'Swapped'], [{ near: 'REFUNDED' }, 'Still checking'], [{ near: 'REFUNDED', back: true }, 'Refunded'], [{ near: 'FAILED' }, 'Unclear'], [{ near: 'SIMULATED' }, 'Simulated']] as const) assert.equal(wordFor({ ...e, ...change } as never), word, JSON.stringify(change));
  });
  void it('no page or document promises too much, and nobody is called by an old name', () => {
    const told = [...src.filter((f) => f.startsWith('src/app') || ['src/facts.ts', 'src/tracks.ts', 'src/words.ts', 'src/settings.ts'].includes(f)), 'README.md', ...Object.keys(DOCS), 'docs/DEMO.md', 'LATER.md'];
    for (const f of told) assert.doesNotMatch(code(f), /untraceable|100% anonymous|\bmixer\b|guarantee|\bAda\b|the first (project|app|site|tool)|the only (project|app|site|tool)/i, f);
  });
  void it('real money may never go to the two addresses that nobody owns', () => { for (const z of [PRACTICE_ZEC, COMPARE_ZEC, PRACTICE_ZEC.toUpperCase(), ` ${COMPARE_ZEC} `]) { assert.equal(mayPay(NETWORKS[56], z), false); assert.equal(mayPay(NETWORKS[97], z), true); } });
  void it('the documents match the saved files and the site', () => { for (const [file, made] of Object.entries(DOCS)) assert.equal(text(file), made, `${file} is old. Run: node scripts/documents.ts`); });
});

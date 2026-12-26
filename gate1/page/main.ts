// Gate 1, checks 2 (no-key half), 3 and 4. Every request goes through Nym, except the direct ones that the browser must refuse.
import { checkZcashAddress } from './core/zaddr.ts';
import { close, load, open, PORT, sockets } from './line.ts';
import { leftovers, wipe } from './storage.ts';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const ua = navigator.userAgent, ios = /iPhone|iPad/.test(ua);
const device = `${ios ? 'iPhone or iPad' : /Android/.test(ua) ? 'Android' : 'Computer'}, ${ua.match(/(?:CriOS|Chrome|Firefox|FxiOS)\/\d+/)?.[0].replace('CriOS', 'Chrome') ?? 'other browser'}${ios ? " (runs on Safari's engine)" : ''}`;
const facts: Record<string, string> = Object.fromEntries(['Private line', 'Gateway port', 'BNB Chain server A through Nym', 'BNB Chain server B through Nym', 'Our test endpoint through Nym', 'Direct calls', 'NEAR two-address check, no key', 'NoirWallet', 'Left in browser storage', 'Problem'].map((k) => [k, 'not tested']));
facts.Problem = 'none';
const details: string[] = [];
const show = () => { $<HTMLTextAreaElement>('out').value = [`Offrecord Gate 1, ${new Date().toISOString().slice(0, 16)}Z`, `Device: ${device}`, ...Object.entries(facts).map(([k, v]) => `${k}: ${v}`), '', 'Details', ...details].join('\n'); };
const note = (key: string, value: string) => { facts[key] = value; show(); };
const problem = (text: string) => note('Problem', facts.Problem === 'none' ? text : `${facts.Problem} | ${text}`);
function say(list: 'line' | 'wallet', result: 'PASS' | 'FAIL' | 'UNCLEAR' | 'INFO', text: string) { const li = document.createElement('li'); li.textContent = `${result}: ${text}`; $(list).append(li); details.push(li.textContent); show(); }
const secs = (from: number) => `${((performance.now() - from) / 1000).toFixed(1)} seconds`;
// Error text is shown, so take out anything that could be an address first.
const tidy = (e: unknown) => String((e as Error)?.message ?? e).replace(/0x[0-9a-fA-F]{6,}/g, '0x...').replace(/\b[ut]u?1[a-zA-Z0-9]{20,}/g, '(address)').replace(/\b\d+\.\d+\.\d+\.\d+\b/g, 'x.x.x.x').slice(0, 300);
const limit = <T>(work: Promise<T>, ms: number) => Promise.race([work, new Promise<never>((_, no) => setTimeout(() => no(new Error(`no answer in ${ms / 1000} seconds`)), ms))]);
const allowed = (s: { port: string; secure: boolean }) => s.secure && s.port === PORT;
const ports = () => [...new Set(sockets.map((s) => `${s.port}${s.secure ? '' : ' without encryption'} (${s.open ? 'opened' : allowed(s) ? 'did not open' : 'refused by this page'})`))].join(', ') || 'none tried';
const wrongPort = () => { const s = sockets.find((x) => !allowed(x)); return s && `Nym picked a gateway on port ${s.port}${s.secure ? '' : ' without encryption'}. This page only allows secure connections on port ${PORT}, so the browser refused it. That is our rule, not your network. Reload the page to get another gateway.`; };

async function reportStorage(when: string, wiped?: { removed: number; stuck: number }) {
  const left = await leftovers(), text = left.length ? left.join('; ') : 'nothing';
  if (wiped) say('line', wiped.stuck ? 'FAIL' : 'INFO', `${when}: deleted ${wiped.removed} Nym database(s)${wiped.stuck ? `, but ${wiped.stuck} would not go` : ''}`);
  say('line', left.length ? 'FAIL' : 'PASS', `${when}: left in browser storage: ${text}`); note('Left in browser storage', text); $('left').textContent = text;
}

// Two unfunded deposit addresses arrive after the # in the link, which a browser never sends to a server.
const given = new URLSearchParams(location.hash.slice(1));
const deposit = (name: string) => { const a = given.get(name) ?? ''; return /^0x[0-9a-fA-F]{40}$/.test(a) ? a : ''; };

/** Tries to go around Nym. "Answered" means a server replied, even if the reply is hidden from us (no-cors). "Refused" needs the browser's own report naming our rule. Anything else is unclear. */
async function direct(url: string): Promise<{ result: 'refused' | 'answered' | 'unclear'; time: string; why: string }> {
  const from = performance.now(), to = new URL(url).origin; let ruled = false, why = '';
  const seen = (e: SecurityPolicyViolationEvent) => { if (e.effectiveDirective === 'connect-src' && e.disposition === 'enforce' && e.blockedURI.startsWith(to)) ruled = true; };
  document.addEventListener('securitypolicyviolation', seen);
  try {
    const rpc = to !== location.origin;
    await fetch(url, { mode: 'no-cors', credentials: 'omit', cache: 'no-store', signal: AbortSignal.timeout(15_000), ...(rpc ? { method: 'POST', body: '{"jsonrpc":"2.0","id":1,"method":"eth_chainId","params":[]}' } : {}) });
    return { result: 'answered', time: secs(from), why };
  } catch (e) { why = tidy(e); for (let i = 0; i < 20 && !ruled; i++) await new Promise((r) => setTimeout(r, 50)); return { result: ruled ? 'refused' : 'unclear', time: secs(from), why }; }
  finally { document.removeEventListener('securitypolicyviolation', seen); }
}

async function run() {
  let t = performance.now();
  try { await load(); say('line', 'PASS', `Nym code downloaded in ${secs(t)}`); } catch (e) { note('Private line', 'did not open'); problem(`Nym's code did not download. Check the connection. (${tidy(e)})`); say('line', 'FAIL', 'Nym code did not download'); return; }
  t = performance.now();
  try { await limit(open(), 90_000); note('Private line', `opened in ${secs(t)}`); say('line', 'PASS', `private line opened in ${secs(t)}`); }
  catch (e) {
    const why = !sockets.length ? "Nym's directory gave no gateway, or could not be reached." : sockets.some((s) => s.open) ? 'The gateway answered, but no Nym exit did. Try again.' : wrongPort() ?? `This network did not let us reach Nym's gateway on port ${PORT}. Try another network, such as mobile data.`;
    note('Private line', `did not open, gave up after ${secs(t)}`); problem(`${why} Nym said: ${tidy(e)}`); say('line', 'FAIL', `the private line did not open. ${why} Nothing was sent.`); return;
  } finally { note('Gateway port', ports()); }

  const { mixFetch } = await load();
  const ask = async (name: string, url: string, good: (status: number, body: string) => string | false, init?: RequestInit, retries = 0): Promise<{ ok: boolean; text: string }> => {
    const from = performance.now(), again = (why: string) => { say('line', 'INFO', `${name}: ${why}, ${secs(from)}. Trying once more.`); return ask(name, url, good, init, retries - 1); };
    try { const r = await mixFetch(url, { ...init, signal: AbortSignal.timeout(60_000) }), body = await r.text(), ok = good(r.status, body); if (ok === false && retries) return again(`unexpected answer, HTTP ${r.status}`); if (ok === false) problem(`${name} gave an unexpected answer (HTTP ${r.status}).`); say('line', ok === false ? 'FAIL' : 'PASS', `${name}: ${ok === false ? `unexpected answer, HTTP ${r.status}` : ok}, ${secs(from)}`); return { ok: ok !== false, text: ok === false ? `no, unexpected answer (HTTP ${r.status}), ${secs(from)}` : `yes, ${secs(from)}` }; }
    catch (e) { const why = (e as Error)?.name === 'TimeoutError' ? 'no answer in 60 seconds' : tidy(e); if (retries) return again(why); problem(`${name} did not answer through Nym: ${why}.`); say('line', 'FAIL', `${name}: ${why}, ${secs(from)}`); return { ok: false, text: `no, ${why}` }; }
  };
  const chain = (name: string, host: string, id: number) => ask(name, `https://${host}`, (s, b) => { try { return s === 200 && Number(JSON.parse(b).result) === id && `answered as chain ${id}`; } catch { return false; } }, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'eth_chainId', params: [] }) });
  await ask('Outside address', 'https://api.ipify.org', (s, b) => s === 200 && /^[\d.]+$/.test(b) && `servers see Nym's exit, ${b.split('.').slice(0, 2).join('.')}.x.x`, undefined, 1);
  note('BNB Chain server A through Nym', (await chain('BNB Chain server A', 'bsc-dataseed.bnbchain.org', 56)).text);
  note('BNB Chain server B through Nym', (await chain('BNB Chain server B', 'bsc-rpc.publicnode.com', 56)).text);
  await chain('BNB testnet server A', 'bsc-testnet-dataseed.bnbchain.org', 97);
  await chain('BNB testnet server B', 'bsc-testnet-rpc.publicnode.com', 97);
  note('Our test endpoint through Nym', (await ask('Our test endpoint', `${location.origin}/v1/health`, (s, b) => s === 200 && b.includes('"offrecord-gate1"') && 'answered')).text);
  const tally = { refused: 0, answered: 0, unclear: 0 };
  for (const [name, url] of [['Our test endpoint', `${location.origin}/v1/health`], ['BNB Chain server A', 'https://bsc-dataseed.bnbchain.org'], ['BNB Chain server B', 'https://bsc-rpc.publicnode.com']]) {
    const r = await direct(url); tally[r.result]++;
    if (r.result === 'refused') say('line', 'PASS', `${name}, direct: REFUSED by the browser's rule. Nothing was sent.`);
    if (r.result === 'answered') { problem(`${name} ANSWERED a direct call, outside Nym.`); say('line', 'FAIL', `${name}, direct: ANSWERED, ${r.time}. A real connection left this browser outside Nym.`); }
    if (r.result === 'unclear') { problem(`A direct call to ${name} failed, but the browser did not say why.`); say('line', 'UNCLEAR', `${name}, direct: NO ANSWER, ${r.time}, and the browser reported no rule. It may have been refused, or the network may have failed: ${r.why}`); }
  }
  note('Direct calls', `${tally.refused} refused, ${tally.answered} answered, ${tally.unclear} unclear`);
  const p = deposit('private'), o = deposit('ordinary');
  if (p && o) {
    const status = (a: string) => `https://1click.chaindefuser.com/v0/status?depositAddress=${a}`;
    const a = await ask('NEAR, ordinary quote, no key', status(o), (s, b) => s === 200 && b.includes('PENDING_DEPOSIT') && 'found, as it should be');
    const b = await ask('NEAR, private quote, no key', status(p), (s, x) => s === 404 && /not found/i.test(x) && 'not found, as it should be');
    note('NEAR two-address check, no key', a.ok && b.ok ? 'pass' : 'fail');
  } else say('line', 'INFO', 'the two-address check was skipped, because the link carried no addresses');
}
$('open').onclick = async () => {
  $<HTMLButtonElement>('open').disabled = true; $('state').textContent = 'Working. Keep this page open and on screen.';
  try { await run(); } catch (e) { problem(tidy(e)); }
  await reportStorage('After closing the line', await close());
  $('state').textContent = 'Finished. The line is closed. To run it again, reload the page.';
};

$('noir').onclick = async () => {
  const noir = (window as any).noirwallet?.zcash;
  if (!noir) { note('NoirWallet', 'not found in this browser'); say('wallet', 'FAIL', 'NoirWallet was not found in this browser'); return; }
  try {
    const got = await noir.request({ method: 'zcash_requestAccounts' }), r = checkZcashAddress(String(got?.shielded ?? ''));
    say('wallet', 'INFO', `NoirWallet handed over: ${['shielded', 'transparent', 'bonsai'].filter((k) => got?.[k]).map((k) => `${k} (starts ${String(got[k]).slice(0, 3)})`).join(', ') || 'nothing'}`);
    const text = r.ok ? 'handed over a private address, and it passes: Orchard part, no public part' : `handed over an address we refuse: ${r.why}`; note('NoirWallet', text); say('wallet', r.ok ? 'PASS' : 'FAIL', `NoirWallet ${text}`);
  } catch (e) { note('NoirWallet', `did not hand over an address: ${tidy(e)}`); say('wallet', 'FAIL', `NoirWallet: ${tidy(e)}`); }
};
$('copy').onclick = async () => { const box = $<HTMLTextAreaElement>('out'); box.select(); try { await navigator.clipboard.writeText(box.value); $('copy').textContent = 'Copied'; } catch { $('copy').textContent = 'Press copy on your keyboard'; } };
void wipe().then((w) => reportStorage('When the page loaded', w)).then(() => { $<HTMLButtonElement>('open').disabled = false; });
show();

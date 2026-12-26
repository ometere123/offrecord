// Gate 1, checks 2 (no-key half), 3 and 4. Every request below goes through Nym except the one marked "direct", which must be refused.
import { checkZcashAddress } from './core/zaddr.ts';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const report = [`Offrecord Gate 1, ${new Date().toISOString()}`, navigator.userAgent];
const show = () => { $<HTMLTextAreaElement>('out').value = report.join('\n'); };
function say(list: 'line' | 'wallet', result: 'PASS' | 'FAIL' | 'INFO', text: string) {
  const li = document.createElement('li'); li.textContent = `${result}: ${text}`; $(list).append(li); report.push(li.textContent); show();
}
const secs = (from: number) => ((performance.now() - from) / 1000).toFixed(1) + ' s';
const reason = (e: unknown) => String((e as Error)?.message ?? e).slice(0, 300);
const limit = <T>(work: Promise<T>, ms: number) => Promise.race([work, new Promise<never>((_, no) => setTimeout(() => no(new Error(`no answer in ${ms / 1000} seconds`)), ms))]);

// Two unfunded deposit addresses arrive after the # in the link, which a browser never sends to a server.
const given = new URLSearchParams(location.hash.slice(1));
const deposit = (name: string) => { const a = given.get(name) ?? ''; return /^0x[0-9a-fA-F]{40}$/.test(a) ? a : ''; };

$('open').onclick = async () => {
  $<HTMLButtonElement>('open').disabled = true;
  let t = performance.now(); let mix: typeof import('@nymproject/mix-fetch');
  try { mix = await import('@nymproject/mix-fetch'); say('line', 'PASS', `Nym code downloaded in ${secs(t)}`); } catch (e) { say('line', 'FAIL', `Nym code did not load: ${reason(e)}`); return; }
  t = performance.now();
  try { await limit(mix.setupMixTunnel(), 90_000); say('line', 'PASS', `private line opened in ${secs(t)}`); }
  catch (e) { say('line', 'FAIL', `the private line did not open after ${secs(t)}: ${reason(e)}. Nothing was sent. Reload the page to try again.`); return; }

  const ask = async (name: string, url: string, good: (status: number, body: string) => string | false, init?: RequestInit) => {
    const from = performance.now();
    try { const r = await mix.mixFetch(url, { ...init, signal: AbortSignal.timeout(60_000) }), body = await r.text(), ok = good(r.status, body); say('line', ok === false ? 'FAIL' : 'PASS', `${name}: ${ok === false ? `unexpected answer ${r.status}` : ok}, ${secs(from)}`); }
    catch (e) { say('line', 'FAIL', `${name}: ${reason(e)}, ${secs(from)}`); }
  };
  const chain = (name: string, host: string, id: number) => ask(name, `https://${host}`, (s, b) => { try { return s === 200 && Number(JSON.parse(b).result) === id && `answered as chain ${id}`; } catch { return false; } },
    { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'eth_chainId', params: [] }) });
  await ask('Outside address', 'https://api.ipify.org', (s, b) => s === 200 && /^[\d.]+$/.test(b) && `seen as ${b.split('.').slice(0, 2).join('.')}.x.x`);
  await chain('BNB Chain server A', 'bsc-dataseed.bnbchain.org', 56);
  await chain('BNB Chain server B', 'bsc-rpc.publicnode.com', 56);
  await chain('BNB testnet server A', 'bsc-testnet-dataseed.bnbchain.org', 97);
  await chain('BNB testnet server B', 'bsc-testnet-rpc.publicnode.com', 97);
  await ask('Our API through Nym', `${location.origin}/v1/health`, (s, b) => s === 200 && b.includes('"offrecord-gate1"') && 'answered');
  try { await fetch('/v1/health'); say('line', 'FAIL', 'Our API answered a direct call. The browser should have refused it.'); } catch { say('line', 'PASS', 'Our API, direct: refused by the browser, as it should be'); }
  const status = (a: string) => `https://1click.chaindefuser.com/v0/status?depositAddress=${a}`, p = deposit('private'), o = deposit('ordinary');
  if (p && o) {
    await ask('NEAR, ordinary quote, no key', status(o), (s, b) => s === 200 && b.includes('PENDING_DEPOSIT') && 'found, as it should be');
    await ask('NEAR, private quote, no key', status(p), (s, b) => s === 404 && /not found/i.test(b) && 'not found, as it should be');
  } else say('line', 'INFO', 'the two-address check was skipped, because the link carried no addresses');
  say('line', 'INFO', 'finished');
};

const judge = (from: string, address: string) => { const r = checkZcashAddress(address); say('wallet', r.ok ? 'PASS' : 'FAIL', `${from}: ${r.ok ? 'private address accepted. It has an Orchard part and no public part.' : r.why}`); };
$('noir').onclick = async () => {
  const noir = (window as any).noirwallet?.zcash;
  if (!noir) { say('wallet', 'FAIL', 'NoirWallet was not found in this browser'); return; }
  try {
    const got = await noir.request({ method: 'zcash_requestAccounts' });
    say('wallet', 'INFO', `NoirWallet handed over: ${['shielded', 'transparent', 'bonsai'].filter((k) => got?.[k]).map((k) => `${k} (${String(got[k]).slice(0, 3)}...)`).join(', ') || 'nothing'}`);
    judge('NoirWallet', String(got?.shielded ?? ''));
  } catch (e) { say('wallet', 'FAIL', `NoirWallet: ${reason(e)}`); }
};
$('check').onclick = () => { const box = $<HTMLTextAreaElement>('paste'); judge('Pasted address', box.value); box.value = ''; };
$('copy').onclick = async () => { $<HTMLTextAreaElement>('out').select(); try { await navigator.clipboard.writeText(report.join('\n')); $('copy').textContent = 'Copied'; } catch { $('copy').textContent = 'Press copy on your keyboard'; } };
show();

// Gate 1, check 2, server half: how soon does NEAR's status page know a new quote, when asked with the key?
//   node gate1/status-timing.mjs <u1 address> <0x address, for refunds>
// Makes one private and one ordinary quote and never funds them. Moves no money. Prints no key.
import { execFileSync } from 'node:child_process';
const API = 'https://1click.chaindefuser.com', KEY = (process.env.ONECLICK_API_KEY ?? '').replace(/[^\x21-\x7e]|["\\]/g, '');
const [recipient = '', refundTo = ''] = process.argv.slice(2);
if (!/^u1[a-z0-9]{40,}$/.test(recipient) || !/^0x[0-9a-fA-F]{40}$/.test(refundTo)) { console.error('Usage: node gate1/status-timing.mjs <u1...> <0x...>'); process.exit(1); }
function call(path, body) {
  const conf = ['silent', 'show-error', 'max-time = 40', 'write-out = "\\n%{http_code}"', `url = "${API}${path}"`, 'header = "Content-Type: application/json"'];
  if (KEY) conf.push(`header = "X-API-Key: ${KEY}"`); if (body) conf.push(`data = ${JSON.stringify(JSON.stringify(body))}`);
  const out = execFileSync('curl', ['-K', '-'], { input: conf.join('\n'), encoding: 'utf8' }), at = out.lastIndexOf('\n');
  return { code: Number(out.slice(at + 1)), json: JSON.parse(out.slice(0, at)) };
}
const base = { dry: false, swapType: 'EXACT_INPUT', slippageTolerance: 200, originAsset: 'nep141:bnb-0x55d398326f99059ff775485246999027b3197955.omdep.near', depositType: 'ORIGIN_CHAIN', destinationAsset: 'nep141:zec.omft.near', amount: '5000000000000000000', recipient, recipientType: 'DESTINATION_CHAIN', refundTo, refundType: 'ORIGIN_CHAIN', connectedWallets: [refundTo] };
for (const [name, extra] of [['private', { confidentiality: 'basic' }], ['ordinary', {}]]) {
  const asked = Date.now(), { code, json } = call('/v0/quote', { ...base, ...extra, deadline: new Date(asked + 30 * 60e3).toISOString() }), got = Date.now();
  if (!json.quote?.depositAddress) { console.log(`${name}: quote REFUSED (${code}) ${String(json.message ?? '').slice(0, 300)}`); continue; }
  let tries = 0, s; do { tries++; s = call(`/v0/status?depositAddress=${json.quote.depositAddress}`); } while (s.code !== 200 && Date.now() - got < 60e3);
  console.log(`${name}: quote in ${got - asked} ms, setting "${json.quoteRequest.confidentiality}". With the key: ${s.code === 200 ? s.json.status : 'NOT FOUND, ' + s.code} after ${tries} lookup(s), ${Date.now() - got} ms after the quote came back.`);
  console.log(`  ${API}/v0/status?depositAddress=${json.quote.depositAddress}`);
}

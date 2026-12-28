// Saves what the Trace page shows when a live check is not available: the contract's answers to the six attacks, and NEAR's words for two unfunded quotes.
//
//   npm run evidence                 Runs the attacks again and saves the answers.
//   PAIR=new npm run evidence        Also makes a new pair of unfunded NEAR quotes. Needs ONECLICK_API_KEY. It spends nothing.
//
// It saves answers, addresses that NEAR made for one use, and dates. It never saves raw requests, signatures, keys or a ZEC address.
import { readFileSync, writeFileSync } from 'node:fs';
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';
import { ATTACKS } from '../src/attacks.ts';
import { nearKnows } from '../src/net/direct.ts';
import { ordinary, quote } from '../src/server/oneclick.ts';
import { PRACTICE_ZEC } from '../src/settings.ts';

const FILE = 'docs/evidence/trace.json', saved = JSON.parse(readFileSync(FILE, 'utf8').toString() || '{}'), at = new Date().toISOString();
const attacks: Record<string, string> = {}; for (const a of ATTACKS) { attacks[a.id] = await a.run(); console.log(a.button, '->', attacks[a.id], attacks[a.id] === a.expect ? '' : `EXPECTED ${a.expect}`); }
if (ATTACKS.some((a) => attacks[a.id] !== a.expect)) { console.error('Not saved, because an answer was not the expected one.'); process.exit(1); }
if (process.env.PAIR === 'new') {
  const now = Math.floor(Date.now() / 1000), nobody = privateKeyToAccount(generatePrivateKey()).address, setup = { key: process.env.ONECLICK_API_KEY, privateRoute: true, call: fetch }, ask = { reward: 5n * 10n ** 18n, recipient: PRACTICE_ZEC, refundTo: nobody, company: nobody, now };
  const [secret, plain] = await Promise.all([quote(setup, ask) as Promise<{ quote: { depositAddress: string } }>, ordinary(setup, ask, PRACTICE_ZEC)]); saved.near = { made: at, ordinary: { address: plain, word: '' }, private: { address: secret.quote.depositAddress, word: '' } };
}
if (saved.near && process.env.NEAR !== 'skip') for (const which of ['ordinary', 'private']) { const a = await nearKnows(saved.near[which].address); saved.near[which].word = a.word; saved.near.asked = at; console.log('NEAR,', which, '->', a.word); }
writeFileSync(FILE, JSON.stringify({ ...saved, attacks: { asked: at, answers: attacks } }, null, 2) + '\n');
await import('./documents.ts').then((d) => d.writeDocuments());

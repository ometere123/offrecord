// The hard cases, against the live API and the live test network contract: 20 tips at once, a copied tip, a double click and a cut connection. Free test money.
//   node --env-file=.env scripts/live.ts      Needs TEST_COMPANY_KEY, a wallet with a little test BNB. Uses 23 of the 300 tips a day.
// It saves counts and transaction links in docs/evidence/live-97.json. It never saves a tip, a code or a key.
import { writeFileSync } from 'node:fs';
import { x25519 } from '@noble/curves/ed25519.js';
import { createPublicClient, createWalletClient, http, parseEther, parseEventLogs, stringToHex, type Hex } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { bscTestnet } from 'viem/chains';
import { OFFRECORD, TOKEN } from '../src/abi.ts';
import { fromHex, toHex } from '../src/core/bytes.ts';
import { keysFrom, newCode, readCode } from '../src/core/code.ts';
import { inboxMessage, inboxSecretFrom, open, seal } from '../src/core/envelope.ts';
import { makeStamp } from '../src/core/stamp.ts';
import { API_ORIGIN, NETWORKS } from '../src/settings.ts';

const on = NETWORKS[97], company = privateKeyToAccount(process.env.TEST_COMPANY_KEY as Hex), pub = createPublicClient({ chain: bscTestnet, transport: http(on.servers[0]) }), wallet = createWalletClient({ account: company, chain: bscTestnet, transport: http(on.servers[0]) });
const link = (h: string) => `${on.explorer}/tx/${h}`, wait = (ms: number) => new Promise((r) => setTimeout(r, ms)), inbox = inboxSecretFrom(fromHex(await company.signMessage({ message: inboxMessage(97, on.contract) })));
const send = async (to: Hex, abi: any, functionName: string, args: unknown[]) => { const hash = await wallet.writeContract({ address: to, abi, functionName, args }), r = await pub.waitForTransactionReceipt({ hash }); if (r.status !== 'success') throw new Error(`${functionName} failed`); return r; };
const post = async (body: object, signal?: AbortSignal) => { const r = await fetch(`${API_ORIGIN}/v1/tip`, { method: 'POST', body: JSON.stringify({ chain: 97, ...body }), signal }); return { status: r.status, body: (await r.json()) as { tipId: number; transaction: Hex; error?: string } }; };
const sealed = (caseId: number) => { const k = keysFrom(readCode(newCode())), claimKey = k.account.address, envelope = seal({ message: 'A test tip.', locked: 'A test proof.', lockKey: k.lockKey, inboxKey: x25519.getPublicKey(inbox), bound: { chainId: 97, contract: on.contract, caseId, claimKey, lockHash: k.lockHash } }); return { caseId, claimKey, lockHash: k.lockHash, envelope: toHex(envelope), stamp: makeStamp(caseId, claimKey, envelope) }; };
const tipOf = async (claimKey: Hex) => (await pub.readContract({ address: on.contract, abi: OFFRECORD, functionName: 'statusOf', args: [claimKey] }))[0];
const countOf = async (caseId: number) => (await pub.readContract({ address: on.contract, abi: OFFRECORD, functionName: 'getCase', args: [caseId] }))[0].tipCount;

/** The number of tips, once it has stopped changing. A server can be a few blocks behind. */
const settled = async (caseId: number) => { let last = -1; for (let same = 0; same < 3; ) { const n = await countOf(caseId); same = n === last ? same + 1 : 0; last = n; await wait(1500); } return last; };

const R = parseEther('5'), now = Math.floor(Date.now() / 1000); await send(on.token, TOKEN, 'mint', [company.address, R]); await send(on.token, TOKEN, 'approve', [on.contract, R]);
const opened = await send(on.contract, OFFRECORD, 'openCase', [R, now + 86_400, now + 2 * 86_400, toHex(x25519.getPublicKey(inbox)), stringToHex('A test of our own API\nNorthgate Rail is an invented company.')]), caseId = parseEventLogs({ abi: OFFRECORD, eventName: 'CaseOpened', logs: opened.logs })[0]!.args.caseId;
console.log(`Case ${caseId} is open.`);
const twenty = Array.from({ length: 20 }, () => sealed(caseId)), from = Date.now(), got = await Promise.all(twenty.map((t) => post(t))), seconds = Math.round((Date.now() - from) / 100) / 10, good = got.filter((g) => g.status === 200);
const nonces = await Promise.all(good.map(async (g) => (await pub.getTransaction({ hash: g.body.transaction })).nonce)); const landed = await settled(caseId); console.log(`20 at once: ${good.length} answered${good.length < 20 ? ` (others: ${got.filter((g) => g.status !== 200).map((g) => `${g.status} ${g.body.error}`).join(', ')})` : ''}, ${landed} on the contract, ${new Set(nonces).size} different transaction numbers, ${seconds} s.`);
const copy = keysFrom(readCode(newCode())).account.address, copied = await post({ ...twenty[0]!, claimKey: copy, stamp: makeStamp(caseId, copy, fromHex(twenty[0]!.envelope)) }), opens = (claimKey: string) => { try { open(fromHex(twenty[0]!.envelope), inbox, { chainId: 97, contract: on.contract, caseId, claimKey, lockHash: twenty[0]!.lockHash }); return true; } catch { return false; } }; console.log(`Copied tip: the original opens: ${opens(twenty[0]!.claimKey)}, the copy opens: ${opens(copy)}.`);
const d = sealed(caseId), before = await settled(caseId), both = await Promise.all([post(d), post(d)]); const doubled = (await settled(caseId)) - before; console.log(`Double click: ${both.map((x) => x.status).join(' and ')}, ${doubled} tip on the contract.`);
const l = sealed(caseId), cut = new AbortController(), start = await settled(caseId); setTimeout(() => cut.abort(), 900); const lost = await post(l, cut.signal).then(() => 'answered', () => 'cut'); let id = 0; for (let i = 0; i < 20 && !id; i++) { await wait(1500); id = Number(await tipOf(l.claimKey)); } const again = await post(l); const after = (await settled(caseId)) - start; console.log(`Cut connection: ${lost}. Found by its key afterwards: ${id > 0}. Sent again: ${again.status}. ${after} tip on the contract.`);
const ok = good.length === 20 && landed === 20 && new Set(nonces).size === 20 && opens(twenty[0]!.claimKey) && !opens(copy) && copied.status === 200 && doubled === 1 && id > 0 && after === 1; console.log(ok ? 'All as expected.' : 'NOT as expected. Nothing was saved.'); if (!ok) process.exit(1);
writeFileSync('docs/evidence/live-97.json', JSON.stringify({ ran: new Date().toISOString(), case: caseId, opened: link(opened.transactionHash), rows: [
  { what: '20 tips at the same moment', result: `All 20 landed in ${seconds} seconds, each with its own transaction number.`, link: link(good[0]!.body.transaction) }, { what: 'A tip copied under another key', result: 'The contract stored it. The original opened, and the copy did not.', link: link(copied.body.transaction) },
  { what: 'The same tip sent twice at once, as in a double click', result: 'It landed once.', link: link(both.find((x) => x.status === 200)!.body.transaction) }, { what: 'The connection cut right after sending', result: `The tip was found by its key alone, and sending it again did not add a second one.`, link: '' } ] }, null, 2) + '\n');

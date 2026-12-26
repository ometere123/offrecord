// "Try to steal it": six real attacks on the live contract. They are free test calls, so nothing is sent and nothing changes. The contract's own answer is what the page prints.
import { decodeFunctionData, encodeFunctionData, type Hex } from 'viem';
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';
import { KEPT } from '../cases.config.ts';
import { NO_LOCK, OFFRECORD } from './abi.ts';
import { fromHex } from './core/bytes.ts';
import { claimTypedData } from './core/claim.ts';
import { open } from './core/envelope.ts';
import { attempt, tipsOf, transactionInput } from './net/direct.ts';
import { NETWORKS } from './settings.ts';

const on = NETWORKS[97], soon = () => Math.floor(Date.now() / 1000) + 1200;
const data = (functionName: 'claim' | 'approve' | 'returnReward' | 'postTip', args: readonly unknown[]): Hex => encodeFunctionData({ abi: OFFRECORD, functionName, args } as never);
/** You are the thief: a brand new address and key, made in this browser for one press of the button. */
async function steal(tipId: number, from = privateKeyToAccount(generatePrivateKey())) { const c = { tipId, payTo: from.address, validUntil: soon(), lockKey: NO_LOCK }; return attempt(on, from.address, data('claim', [c.tipId, c.payTo, c.validUntil, c.lockKey, await from.signTypedData(claimTypedData(97, on.contract, c))])); }
export type Attack = { id: string; button: string; expect: string; why: string; run: () => Promise<string> };
const ALLOWED = 'It went through', COPY = 'The copy does not open';

export const ATTACKS: Attack[] = [
  { id: 'redirect', button: 'Send the reward to my address', expect: 'BadSignature', why: `Tip ${KEPT.approved.tipId} is approved and nobody has claimed it. You sign a claim that pays you. The contract wants the tipster’s own signature, and that signature names the address.`, run: async () => (await steal(KEPT.approved.tipId)) || ALLOWED },
  { id: 'early', button: 'Claim before approval', expect: 'NotApproved', why: `Tip ${KEPT.open.tipId} is waiting in an open case. No claim works until the company approves it.`, run: async () => (await steal(KEPT.open.tipId)) || ALLOWED },
  { id: 'twice', button: 'Claim it twice', expect: 'NotApproved', why: `We read the genuine claim that paid tip ${KEPT.paid.tipId} from BNB Chain, and send exactly the same one again.`, run: async () => { const input = await transactionInput(on, KEPT.paid.claim); if (decodeFunctionData({ abi: OFFRECORD, data: input }).functionName !== 'claim') throw new Error('not a claim'); return (await attempt(on, privateKeyToAccount(generatePrivateKey()).address, input)) || ALLOWED; } },
  { id: 'stranger', button: 'Approve a tip as a stranger', expect: 'NotCompany', why: `Tip ${KEPT.open.tipId} belongs to a case you did not open. Nobody but its company can approve it, and that includes us.`, run: async () => (await attempt(on, privateKeyToAccount(generatePrivateKey()).address, data('approve', [KEPT.open.tipId]))) || ALLOWED },
  { id: 'back', button: 'Take the reward back after approving', expect: 'TooEarly', why: `Case ${KEPT.approved.caseId} has an approved tip. Its money can go back to the company once nobody has claimed it for 90 days, and not before.`, run: async () => (await attempt(on, privateKeyToAccount(generatePrivateKey()).address, data('returnReward', [KEPT.approved.caseId]))) || ALLOWED },
  { id: 'copy', button: 'Copy a sealed tip and post it as mine', expect: COPY, why: `You take the sealed tip in case ${KEPT.open.caseId} and post it under your own key. The contract would store it, because it can’t read it. Then the company tries to open both. The seal is tied to the first writer’s key, so yours stays shut and gets ignored. We published this one case’s inbox key so that your browser can check.`,
    run: async () => {
      const thief = privateKeyToAccount(generatePrivateKey()).address, tip = (await tipsOf(on, KEPT.open.caseId, 1)).find((t) => t.id === KEPT.open.tipId); if (!tip) throw new Error('the tip was not there');
      const refused = await attempt(on, thief, data('postTip', [KEPT.open.caseId, thief, tip.facts.lockHash, tip.envelope])); if (refused) return refused;
      const opens = (claimKey: string) => { try { open(fromHex(tip.envelope), fromHex(KEPT.open.inboxKey), { chainId: 97, contract: on.contract, caseId: KEPT.open.caseId, claimKey, lockHash: tip.facts.lockHash }); return true; } catch { return false; } };
      if (!opens(tip.facts.claimKey)) throw new Error('the original did not open'); return opens(thief) ? 'The copy opens' : COPY;
    } },
];

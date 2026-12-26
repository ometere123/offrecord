// The practice company, run by our server and labelled so everywhere. It can read the tips in practice cases, because it is the company.
import { x25519 } from '@noble/curves/ed25519.js';
import { encodeFunctionData, parseEther, stringToHex, type Hex } from 'viem';
import type { PrivateKeyAccount } from 'viem/accounts';
import { ask, OFFRECORD, read, TOKEN } from '../abi.ts';
import { fromHex, toHex } from '../core/bytes.ts';
import { inboxMessage, inboxSecretFrom, open, unlock } from '../core/envelope.ts';
import { PRACTICE, practiceBrief } from '../practice-case.ts';
import type { Network } from '../settings.ts';
import type { Chain } from './chain.ts';

export const inboxOf = async (company: PrivateKeyAccount, net: Network) => inboxSecretFrom(fromHex(await company.signMessage({ message: inboxMessage(net.chain, net.contract) })));

/** What to send, in order, to have a fresh practice case. Practice USDT is free, so the company tops itself up when it runs low. */
export async function openCase(chain: Chain, company: PrivateKeyAccount, now: number): Promise<{ to: Hex; data: Hex }[]> {
  const { net } = chain, reward = parseEther(String(PRACTICE.reward)), out: { to: Hex; data: Hex }[] = [];
  const amount = async (functionName: 'balanceOf' | 'allowance', args: readonly Hex[]) => BigInt(await chain.view(net.token, encodeFunctionData({ abi: TOKEN, functionName, args } as never)));
  const [has, allowed] = await Promise.all([amount('balanceOf', [company.address]), amount('allowance', [company.address, net.contract])]);
  if (has < reward) out.push({ to: net.token, data: encodeFunctionData({ abi: TOKEN, functionName: 'mint', args: [company.address, reward * 1000n] }) });
  if (allowed < reward) out.push({ to: net.token, data: encodeFunctionData({ abi: TOKEN, functionName: 'approve', args: [net.contract, reward * 1000n] }) });
  const key = toHex(x25519.getPublicKey(await inboxOf(company, net)));
  out.push({ to: net.contract, data: encodeFunctionData({ abi: OFFRECORD, functionName: 'openCase', args: [reward, now + 86_400, now + 2 * 86_400, key, stringToHex(practiceBrief)] }) });
  return out;
}
/** Opens the sealed tips of one practice case the way a company would. A copied or altered tip does not open.
 *  The locked part opens only once a claim has put its key on the chain. */
export async function readTip(chain: Chain, company: PrivateKeyAccount, caseId: number, tipId: number): Promise<{ message: string; locked: boolean; opened?: string } | undefined> {
  const { net } = chain, [ids, tips, envelopes] = read('getTips', await chain.view(net.contract, ask('getTips', [caseId, 0n, 20n]))), i = ids.indexOf(tipId);
  if (i < 0) return undefined;
  try { const o = open(fromHex(envelopes[i]), await inboxOf(company, net), { chainId: net.chain, contract: net.contract, caseId, claimKey: tips[i].claimKey, lockHash: tips[i].lockHash }); const locked = o.lockedBox.length > 0, shut = /^0x0*$/.test(tips[i].lockKey); return { message: o.message, locked, ...(locked && !shut ? { opened: unlock(o.lockedBox, fromHex(tips[i].lockKey)) } : {}) }; } catch { return undefined; }
}

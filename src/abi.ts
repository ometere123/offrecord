// The contract's words, and small helpers to ask it things and read its answers. Nothing here calls the network.
import { decodeErrorResult, decodeFunctionResult, encodeFunctionData, parseAbi, type ContractFunctionArgs, type ContractFunctionName, type ContractFunctionReturnType, type Hex } from 'viem';

export const OFFRECORD = parseAbi([
  'struct Case { address company; uint96 reward; uint40 tipsClose; uint40 decideBy; uint40 claimBy; uint32 tipCount; uint32 approvedTip; uint8 state; bytes32 inboxKey; address brief; }',
  'struct Tip { uint32 caseId; uint40 postedAt; address claimKey; bytes32 lockHash; bytes32 lockKey; address envelope; }',
  'function openCase(uint96 reward, uint40 tipsClose, uint40 decideBy, bytes32 inboxKey, bytes brief) returns (uint32 caseId)',
  'function approve(uint32 tipId)', 'function returnReward(uint32 caseId)',
  'function postTip(uint32 caseId, address claimKey, bytes32 lockHash, bytes envelope) returns (uint32 tipId)',
  'function claim(uint32 tipId, address payTo, uint40 validUntil, bytes32 lockKey, bytes signature)',
  'function getCase(uint32 caseId) view returns (Case c, bytes brief)',
  'function getTips(uint32 caseId, uint256 from, uint256 count) view returns (uint32[] ids, Tip[] tips, bytes[] envelopes)',
  'function statusOf(address claimKey) view returns (uint32 tipId, Tip t, Case c)',
  'function caseCount() view returns (uint32)', 'function tipCount() view returns (uint32)', 'function maxReward() view returns (uint96)', 'function token() view returns (address)',
  'event CaseOpened(uint32 indexed caseId, address indexed company, uint96 reward, uint40 tipsClose, uint40 decideBy)',
  'event TipPosted(uint32 indexed caseId, uint32 indexed tipId, address claimKey)',
  'event TipApproved(uint32 indexed caseId, uint32 indexed tipId, uint40 claimBy)',
  'event RewardPaid(uint32 indexed caseId, uint32 indexed tipId, address payTo, uint96 reward)',
  'event RewardReturned(uint32 indexed caseId, uint96 reward)',
  'error BadReward()', 'error BadDates()', 'error BadBrief()', 'error BadInboxKey()', 'error BadEnvelope()', 'error BadClaimKey()', 'error NotOpen()', 'error TipsClosed()',
  'error NotCompany()', 'error TooLate()', 'error TooEarly()', 'error NotApproved()', 'error QuoteExpired()', 'error WrongLockKey()', 'error BadPayTo()', 'error BadSignature()',
  'error TransferFailed()', 'error TransferFromFailed()',
]);
export const TOKEN = parseAbi(['function balanceOf(address) view returns (uint256)', 'function allowance(address owner, address spender) view returns (uint256)', 'function approve(address spender, uint256 amount) returns (bool)', 'function transfer(address to, uint256 amount) returns (bool)', 'function mint(address to, uint256 amount)', 'event Transfer(address indexed from, address indexed to, uint256 amount)']);

/** The contract's five states, in its own order. */
export const State = { None: 0, Open: 1, Approved: 2, Paid: 3, Returned: 4 } as const;
export const NO_LOCK = `0x${'0'.repeat(64)}` as const;

type Abi = typeof OFFRECORD;
type View = ContractFunctionName<Abi, 'view'>;
export const ask = <N extends View>(functionName: N, args: ContractFunctionArgs<Abi, 'view', N>): Hex => encodeFunctionData({ abi: OFFRECORD, functionName, args } as never);
export const read = <N extends View>(functionName: N, data: Hex) => decodeFunctionResult({ abi: OFFRECORD, functionName, data } as never) as ContractFunctionReturnType<Abi, 'view', N>;
export type Status = ReturnType<typeof read<'statusOf'>>;
export type CaseFacts = ReturnType<typeof read<'getCase'>>[0];
export type TipFacts = ReturnType<typeof read<'getTips'>>[1][number];

/** The contract's own word for why it refused, such as "BadSignature". Empty when the data is not one of its words. */
export function refusal(data: unknown): string { try { return decodeErrorResult({ abi: OFFRECORD, data: data as Hex }).errorName; } catch { return ''; } }

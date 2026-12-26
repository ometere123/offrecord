// Every setting that is not a secret, in one place. The pages, the API and the scripts all read this file.
export type Hex = `0x${string}`;
export type Network = {
  chain: 56 | 97; name: string; contract: Hex; token: Hex; tokenName: string;
  /** Two servers from different operators. They have to agree before a tip is sealed. */
  servers: readonly [string, string]; explorer: string;
  /** NEAR has no test network, so on testnet the payout step is simulated and says so. */
  near: boolean;
};
export const NETWORKS: Record<56 | 97, Network> = {
  97: { chain: 97, name: 'BNB Chain testnet', contract: '0x1f118af88cfd3038ee8d3c2c78508de95d3cb511', token: '0x75a1002240ef93975eda240988019f08c3bdce7a', tokenName: 'Practice USDT', servers: ['https://bsc-testnet-dataseed.bnbchain.org', 'https://bsc-testnet-rpc.publicnode.com'], explorer: 'https://testnet.bscscan.com', near: false },
  // The mainnet contract is not deployed yet. Its address goes here after the owner's yes. Only the tests set the variable.
  56: { chain: 56, name: 'BNB Chain', contract: (process.env.NEXT_PUBLIC_CONTRACT_56 ?? '0x') as Hex, token: '0x55d398326f99059ff775485246999027b3197955', tokenName: 'USDT', servers: ['https://bsc-dataseed.bnbchain.org', 'https://bsc-rpc.publicnode.com'], explorer: 'https://bscscan.com', near: true },
};
/** The network the site runs on. 97 until the owner says yes to mainnet. */
export const CHAIN: 56 | 97 = process.env.NEXT_PUBLIC_CHAIN === '56' ? 56 : 97;
export const LIVE = CHAIN === 56;

/** Our API. Change this one line when the domain is bought. It must never be in the policy for /tip and /claim. */
export const API_ORIGIN = 'https://offrecord-api.delealufejoel.workers.dev';
export const NEAR_ORIGIN = 'https://1click.chaindefuser.com';
/** Repeats back the address it sees. Asked once, right after a line opens. */
export const ECHO_ORIGIN = 'https://api.ipify.org';
export const MIN_REWARD = 5, MAX_REWARD = 100;
export const SOURCE = 'https://github.com/ometere123/offrecord';

/** The same two pages serve both lines. ?line=practice always means testnet. */
export type Line = 'main' | 'practice';
export const networkOf = (line: Line): Network => NETWORKS[line === 'practice' ? 97 : CHAIN];
/** For someone trying the practice line without a Zcash wallet. Made from random bytes, so nobody can spend from it. Practice sends nothing to it. */
export const PRACTICE_ZEC = 'u1z57ahaac05kvtlckzr2ht20psahkazgwjzp5udgluwxcjkl8f8egqcmfkwvvttylj4a34epkcftutvw5xsqgndfrqhc4xvu5mcsmn4pt';

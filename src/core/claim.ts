export const claimTypedData = (chainId: number, contract: `0x${string}`, m: { tipId: number; payTo: `0x${string}`; validUntil: number; lockKey: `0x${string}` }) => ({
  domain: { name: 'Offrecord', version: '1', chainId, verifyingContract: contract },
  types: { Claim: [{ name: 'tipId', type: 'uint32' }, { name: 'payTo', type: 'address' }, { name: 'validUntil', type: 'uint40' }, { name: 'lockKey', type: 'bytes32' }] },
  primaryType: 'Claim' as const, message: m,
});

// The cases our site may list on /tip. The contract is open to all, but this site never shows a case that hunts for a private person,
// so the owner adds each number here by hand. All of them are about invented companies.
const tests = (process.env.TEST_CASES ?? '').split(',').filter(Boolean).map(Number); // Only the browser tests set this.
export const CASES: Record<56 | 97, readonly number[]> = { 97: [2, 3], 56: tests };

/** Three practice cases kept for the Trace page, so that its attacks always have something real to hit.
 *  The inbox key of the open one is published here on purpose. It lets anyone check that the sealed tip opens and that a copy of it does not. It opens nothing else, and it holds no money. */
export const KEPT = {
  open: { caseId: 4, tipId: 2, inboxKey: '0x374ce1a85385bebb4e0349714e005cee6968caf50ce335c5cec9ebbe022f873e' },
  approved: { caseId: 5, tipId: 3 },
  paid: { caseId: 6, tipId: 4, claim: '0xc1514e922c6e389bf9ecb329bc0a32e36a0cf27fee3e33af4fe8536c22701967' },
} as const;

// The contract's fingerprint, and its public check on Sourcify. BNB Chain may only get exactly what is already on the test network.
import { existsSync, readFileSync } from 'node:fs';
import { keccak256, type Hex } from 'viem';
import { Chain } from '../src/server/chain.ts';
import { NETWORKS } from '../src/settings.ts';

type Artifact = { bytecode: Hex; deployedBytecode: Hex; buildInfoId: string; inputSourceName: string; immutableReferences: Record<string, { start: number; length: number }[]> };
const FILE = 'artifacts/contracts/Offrecord.sol/Offrecord.json', SOURCIFY = 'https://sourcify.dev/server/v2';
export function built(): Artifact { if (!existsSync(FILE)) throw new Error('Stopped. The contract is not compiled here yet. Run "npm test" first.'); return JSON.parse(readFileSync(FILE, 'utf8')) as Artifact; }

/** One number for the whole contract. The compiler also puts a hash of the source files and its settings at the end of the code, so another source or another setting gives another fingerprint. */
export const fingerprint = (code: Hex) => keccak256(code);
/** The code that was really sent to the test network, as both of its servers have it. Our two settings, the token and the largest reward, are the last 64 bytes and are left out: the token has to differ. */
export async function onTestnet(call: typeof fetch): Promise<Hex> {
  const { offrecord } = JSON.parse(readFileSync('docs/evidence/deploy-97.json', 'utf8')) as { offrecord: { transaction: Hex } }, on = NETWORKS[97], chain = new Chain(on, call);
  const [a, b] = await Promise.all(on.servers.map(async (s) => (await chain.rpc<{ input: Hex } | null>('eth_getTransactionByHash', [offrecord.transaction], [s]))?.input)); if (!a || a !== b) throw new Error('Stopped. The two test network servers do not show the same contract.'); return a.slice(0, -128) as Hex;
}
/** The code on the chain, with the places blanked where each copy keeps its own address, network, token and limit. */
export function blanked(code: Hex, a = built()): Hex { let c: string = code; for (const { start, length } of Object.values(a.immutableReferences).flat()) c = c.slice(0, 2 + start * 2) + '0'.repeat(length * 2) + c.slice(2 + (start + length) * 2); return c as Hex; }

/** Sends the source to Sourcify, which builds it again by itself and compares. It is public anyway, and there is no key or account. Returns the public link, but only for an exact match. */
export async function verify(chain: 56 | 97, address: Hex, transaction: Hex, call: typeof fetch, pause: (ms: number) => Promise<unknown> = (ms) => new Promise((r) => setTimeout(r, ms))): Promise<string> {
  const a = built(), build = JSON.parse(readFileSync(`artifacts/build-info/${a.buildInfoId}.json`, 'utf8')) as { input: object; solcLongVersion: string }, get = async (path: string) => (await (await call(`${SOURCIFY}/${path}`, { signal: AbortSignal.timeout(30_000) })).json()) as Record<string, any>, there = async () => (await get(`contract/${chain}/${address}`)).match === 'exact_match', link = `https://repo.sourcify.dev/${chain}/${address}`;
  if (await there()) return link;
  const r = (await (await call(`${SOURCIFY}/verify/${chain}/${address}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ stdJsonInput: build.input, compilerVersion: build.solcLongVersion, contractIdentifier: `${a.inputSourceName}:Offrecord`, creationTransactionHash: transaction }), signal: AbortSignal.timeout(30_000) })).json()) as { verificationId?: string; message?: string };
  let said = r.message ?? ''; if (r.verificationId) for (let i = 0; i < 40; i++) { const v = await get(`verify/${r.verificationId}`); if (v.isJobCompleted) { said = v.error?.message ?? v.contract?.match ?? ''; break; } await pause(3000); }
  if (!(await there())) throw new Error(`Stopped. Sourcify does not show an exact match yet${said ? `. It says: ${String(said).slice(0, 200)}` : ''}. The contract itself is fine. Run the verify step again.`); return link;
}

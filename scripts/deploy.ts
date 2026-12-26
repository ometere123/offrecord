// Puts Practice USDT and Offrecord on BSC testnet.
//
//   npm run deploy:testnet                       Rehearsal. Reads the real testnet, works out the cost, sends nothing.
//   SEND=testnet npm run deploy:testnet          Sends the two transactions. Only after the owner says yes.
//
// Settings, in .env (never committed) or the environment: RELAY_KEY_TESTNET, a new wallet that holds only test BNB. RPC_A and RPC_B are optional.
// It knows no other network, so it can't spend real money. Neither contract has an owner, so the wallet that deploys gets no power over them.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createPublicClient, createWalletClient, encodeAbiParameters, encodeDeployData, formatEther, formatGwei, http, parseEther, type Abi, type Address, type Hex } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { bscTestnet } from 'viem/chains';

const MAX_REWARD = parseEther('100'); // Fixed for good at deployment. USDT on BNB Chain has 18 decimals, like ether.
const SAVED = 'docs/evidence/deploy-97.json';
const { RPC_A = 'https://bsc-testnet-dataseed.bnbchain.org', RPC_B = 'https://bsc-testnet-rpc.publicnode.com', RELAY_KEY_TESTNET, SEND } = process.env;

type Artifact = { abi: Abi; bytecode: Hex; buildInfoId: string };
const artifact = (path: string, name: string): Artifact => JSON.parse(readFileSync(`artifacts/contracts/${path}/${name}.json`, 'utf8'));
const stop = (why: string): never => { console.error(`Stopped: ${why}`); process.exit(1); };

const a = createPublicClient({ chain: bscTestnet, transport: http(RPC_A) }), b = createPublicClient({ chain: bscTestnet, transport: http(RPC_B) });
for (const [name, client] of [['RPC_A', a], ['RPC_B', b]] as const) { const id = await client.getChainId(); if (id !== 97) stop(`${name} answers for chain ${id}, not BSC testnet (97).`); }
if (existsSync(SAVED)) stop(`${SAVED} already exists, so this was deployed before. Move that file away first if you really want a second copy.`);

const token = artifact('test/MockUSDT.sol', 'MockUSDT'), offrecord = artifact('Offrecord.sol', 'Offrecord');
const account = RELAY_KEY_TESTNET ? privateKeyToAccount((RELAY_KEY_TESTNET.startsWith('0x') ? RELAY_KEY_TESTNET : `0x${RELAY_KEY_TESTNET}`) as Hex) : undefined;
const from = account?.address ?? '0x000000000000000000000000000000000000dEaD';
const dataFor = (t: Address) => encodeDeployData({ abi: offrecord.abi, bytecode: offrecord.bytecode, args: [t, MAX_REWARD] });

// Rehearse against the real network. The token address is a stand-in here, because its real one exists only after the first transaction.
const price = await a.getGasPrice(), gasToken = await a.estimateGas({ account: from, data: token.bytecode, gasPrice: 0n }), gasMain = await a.estimateGas({ account: from, data: dataFor('0x000000000000000000000000000000000000bEEF'), gasPrice: 0n });
const cost = (gasToken + gasMain) * price;
console.log(`BSC testnet (97), block ${await a.getBlockNumber()}. Both servers agree on the network.`);
console.log(`Practice USDT: ${gasToken} gas. Offrecord: ${gasMain} gas, largest reward 100 USDT.`);
console.log(`Cost: about ${formatEther(cost)} test BNB at ${formatGwei(price)} gwei. Test BNB is free.`);

// BscScan can check the source by hand, with no account or key: "Standard-Json-Input", then paste this file.
const info = readdirSync('artifacts/build-info').find((f) => f === `${offrecord.buildInfoId}.json`) ?? stop('run the build first.');
const build = JSON.parse(readFileSync(`artifacts/build-info/${info}`, 'utf8')) as { input: object; solcLongVersion: string };
writeFileSync('artifacts/verify-on-bscscan.json', JSON.stringify(build.input));

if (!account) { console.log('RELAY_KEY_TESTNET is not set.'); }
else { const has = await a.getBalance({ address: account.address }); console.log(`The wallet holds ${formatEther(has)} test BNB, which is ${has >= cost * 2n ? 'enough' : 'NOT enough'}.`); if (SEND && has < cost * 2n) stop('add test BNB from a faucet first.'); }
if (SEND !== 'testnet') { console.log('Rehearsal only. Nothing was sent.'); process.exit(0); }
if (!account) stop('RELAY_KEY_TESTNET is needed to send.');

const wallet = createWalletClient({ account: account!, chain: bscTestnet, transport: http(RPC_A) });
async function send(name: string, data: Hex) {
  const hash = await wallet.sendTransaction({ data }); console.log(`${name}: sent, https://testnet.bscscan.com/tx/${hash}`);
  const r = await a.waitForTransactionReceipt({ hash, confirmations: 3 }); if (r.status !== 'success' || !r.contractAddress) return stop(`${name} failed on the chain.`);
  console.log(`${name}: https://testnet.bscscan.com/address/${r.contractAddress}`); return { address: r.contractAddress, transaction: hash, block: Number(r.blockNumber), gas: Number(r.gasUsed) };
}
const usdt = await send('Practice USDT', token.bytecode), main = await send('Offrecord', dataFor(usdt.address));

// Ask the second server what is really there, before anyone relies on it.
const read = (functionName: string) => b.readContract({ address: main.address, abi: offrecord.abi, functionName });
const [t, max] = await Promise.all([read('token'), read('maxReward')]);
if (String(t).toLowerCase() !== usdt.address.toLowerCase() || max !== MAX_REWARD) stop(`the contract on the chain has other settings: token ${t}, largest reward ${max}.`);
mkdirSync('docs/evidence', { recursive: true });
writeFileSync(SAVED, JSON.stringify({ chain: 97, date: new Date().toISOString().slice(0, 10), compiler: build.solcLongVersion, maxReward: '100 USDT', practiceUsdt: usdt, offrecord: main }, null, 2) + '\n');
console.log(`Checked with the second server, and saved in ${SAVED}. Set CONTRACT=${main.address}`);
console.log(`To verify on BscScan: compiler ${build.solcLongVersion}, Standard-Json-Input, artifacts/verify-on-bscscan.json, constructor arguments ${encodeAbiParameters([{ type: 'address' }, { type: 'uint96' }], [usdt.address, MAX_REWARD]).slice(2)}`);

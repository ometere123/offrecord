import hardhatToolboxViem from '@nomicfoundation/hardhat-toolbox-viem';
import { defineConfig } from 'hardhat/config';
// SOLC_PATH is only for machines that cannot download the compiler. Leave it unset otherwise.
const path = process.env.SOLC_PATH;
export default defineConfig({
  plugins: [hardhatToolboxViem],
  solidity: { version: '0.8.27', ...(path ? { path } : {}), settings: { optimizer: { enabled: true, runs: 200 }, viaIR: false, evmVersion: 'cancun' } },
  networks: { local: { type: 'edr-simulated', chainType: 'l1' } },
});

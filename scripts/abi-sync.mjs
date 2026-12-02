// Copies the compiled CrowdChainEscrow ABI into the SPA (docs/17 §4, Q97).
// Run `npm run abi:sync` after changing the contract; it compiles first.
import { readFileSync, writeFileSync } from 'node:fs';

const artifact = JSON.parse(readFileSync('contracts/artifacts/contracts/CrowdChainEscrow.sol/CrowdChainEscrow.json', 'utf8'));
const target = 'resources/frontend/lib/web3/abi/CrowdChainEscrow.json';

writeFileSync(target, `${JSON.stringify({ contractName: artifact.contractName, abi: artifact.abi }, null, 2)}\n`);
console.log(`ABI written to ${target} (${artifact.abi.length} entries).`);

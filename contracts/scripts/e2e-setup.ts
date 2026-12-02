import { readFileSync } from "node:fs";
import path from "node:path";
import { ethers, network } from "hardhat";

/**
 * Playwright setup (Q94): deploy CrowdChainEscrow on the fresh e2e node and
 * create the campaign E2eSeeder prepared, signed by Hardhat account #0 (the
 * admin wallet in .env.e2e). Then mine two blocks so `chain:sync`, which skips
 * the newest 2 blocks, sees the CampaignCreated event.
 *
 *   npx hardhat run scripts/e2e-setup.ts --network e2e
 */
const EXPECTED_ADDRESS = "0x5FbDB2315678afecb367f032d93F642f64180aa3";

async function main() {
  if (network.name !== "e2e") throw new Error("Run this only with --network e2e.");

  const [admin] = await ethers.getSigners();
  const escrow = await (await ethers.getContractFactory("CrowdChainEscrow")).deploy(admin.address);
  await escrow.waitForDeployment();
  const address = await escrow.getAddress();
  if (address !== EXPECTED_ADDRESS) {
    throw new Error(`Deployed at ${address}, expected ${EXPECTED_ADDRESS}. Is the e2e node fresh?`);
  }

  const params = JSON.parse(readFileSync(path.join(__dirname, "..", "..", "storage", "app", "e2e-create-campaign.json"), "utf8"));
  const tx = await escrow.createCampaign(params.id, params.fundraiser, params.ctype, params.deadline, params.amounts, params.times, params.docs_hash);
  await tx.wait();
  await network.provider.send("hardhat_mine", ["0x2"]);

  console.log(`E2E escrow ${address}; campaign ${params.id} created in ${tx.hash}`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

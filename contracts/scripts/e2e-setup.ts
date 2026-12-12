import { readFileSync } from "node:fs";
import path from "node:path";
import { ethers, network } from "hardhat";

/**
 * Playwright setup (Q94): deploy CrowdChainEscrow on the fresh e2e node and
 * create the campaigns E2eSeeder prepared, signed by Hardhat account #0 (the
 * admin wallet in .env.e2e); fund one and release its first stage (Q114).
 * Then mine two blocks so `chain:sync`, which skips the newest 2 blocks, sees
 * every event.
 *
 *   npx hardhat run scripts/e2e-setup.ts --network e2e
 */
interface CampaignParams {
  id: number;
  fundraiser: string;
  ctype: number;
  deadline: number;
  amounts: string[];
  times: number[];
  docs_hash: string;
  goal_wei: string;
}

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

  const seeded: { params: CampaignParams; fund_and_release_first: boolean; short_by_wei: number | null }[] = JSON.parse(
    readFileSync(path.join(__dirname, "..", "..", "storage", "app", "e2e-create-campaigns.json"), "utf8"),
  );

  for (const { params, fund_and_release_first, short_by_wei } of seeded) {
    await (await escrow.createCampaign(params.id, params.fundraiser, params.ctype, params.deadline, params.amounts, params.times, params.docs_hash)).wait();

    if (fund_and_release_first) {
      // Q114: a test donor (account #5, no CrowdChain account) gives the whole goal, then
      // the admin releases stage 1 so the progress spec can submit a proof for it.
      const donor = (await ethers.getSigners())[5]!;
      await (await escrow.connect(donor).donate(params.id, { value: BigInt(params.goal_wei) })).wait();
      await (await escrow.releaseStage(params.id, 0)).wait();
    }
    if (short_by_wei !== null) {
      // D-119: leave the campaign a few wei short, as many rounded RM donations do.
      const donor = (await ethers.getSigners())[5]!;
      await (await escrow.connect(donor).donate(params.id, { value: BigInt(params.goal_wei) - BigInt(short_by_wei) })).wait();
    }
    const extra = fund_and_release_first ? ", funded and stage 1 released" : short_by_wei !== null ? `, ${short_by_wei} wei short of the goal` : "";
    console.log(`E2E campaign ${params.id} created${extra}`);
  }

  await network.provider.send("hardhat_mine", ["0x2"]);
  console.log(`E2E escrow ${address}`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

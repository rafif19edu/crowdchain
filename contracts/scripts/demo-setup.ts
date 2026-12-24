import { readFileSync, writeFileSync } from "node:fs";
import { ethers, network } from "hardhat";

/**
 * Runs the on-chain steps of `php artisan demo:campaigns` on the local
 * node (Hardhat or anvil). The command writes a list of actions to DEMO_ACTIONS; this script
 * sends them in order and writes one result per action to DEMO_RESULTS.
 *
 * The contract owner and donors are impersonated (hardhat_impersonateAccount, which anvil also accepts),
 * so it works whatever wallet the local admin uses. Local node only.
 *
 *   DEMO_ACTIONS=... DEMO_RESULTS=... npx hardhat run scripts/demo-setup.ts --network localhost
 */
type Action =
  | { op: "exists"; id: number }
  | { op: "create"; id: number; fundraiser: string; ctype: number; deadline: number; amounts: string[]; times: number[]; docs_hash: string }
  | { op: "donate"; id: number; from: string; wei: string }
  | { op: "release"; id: number; stage: number }
  | { op: "recordProof"; id: number; stage: number; proof_hash: string }
  | { op: "mine"; blocks: number }
  | { op: "snapshot" }
  | { op: "revert"; snapshot: string };

async function main() {
  if (network.name !== "localhost") throw new Error("Run this only with --network localhost.");

  const address = process.env.CONTRACT_ADDRESS;
  const actionsFile = process.env.DEMO_ACTIONS;
  const resultsFile = process.env.DEMO_RESULTS;
  if (!address || !actionsFile || !resultsFile) throw new Error("Set CONTRACT_ADDRESS, DEMO_ACTIONS and DEMO_RESULTS.");

  if ((await ethers.provider.getCode(address)) === "0x") {
    throw new Error(`No contract at ${address}. Deploy it first: npm --prefix contracts run deploy:local`);
  }

  const escrow = await ethers.getContractAt("CrowdChainEscrow", address);
  const actions: Action[] = JSON.parse(readFileSync(actionsFile, "utf8"));

  const signer = async (who: string) => {
    await network.provider.send("hardhat_impersonateAccount", [who]);
    await network.provider.send("hardhat_setBalance", [who, "0x" + (10n ** 22n).toString(16)]); // 10,000 ETH for gas and gifts
    return ethers.getSigner(who);
  };
  const owner = await signer(await escrow.owner());

  const results: unknown[] = [];
  for (const a of actions) {
    switch (a.op) {
      case "exists": {
        const c = await escrow.getCampaign(a.id);
        results.push({ id: a.id, exists: c.fundraiser !== ethers.ZeroAddress });
        break;
      }
      case "create": {
        const tx = await escrow.connect(owner).createCampaign(a.id, a.fundraiser, a.ctype, a.deadline, a.amounts, a.times, a.docs_hash);
        await tx.wait();
        results.push({ id: a.id, tx: tx.hash });
        break;
      }
      case "donate": {
        const tx = await escrow.connect(await signer(a.from)).donate(a.id, { value: BigInt(a.wei) });
        await tx.wait();
        results.push({ id: a.id, tx: tx.hash });
        break;
      }
      case "release": {
        const tx = await escrow.connect(owner).releaseStage(a.id, a.stage);
        await tx.wait();
        results.push({ id: a.id, stage: a.stage, tx: tx.hash });
        break;
      }
      case "recordProof": {
        const tx = await escrow.connect(owner).recordProof(a.id, a.stage, a.proof_hash);
        await tx.wait();
        results.push({ id: a.id, stage: a.stage, tx: tx.hash });
        break;
      }
      case "snapshot": {
        results.push({ snapshot: await network.provider.send("evm_snapshot", []) });
        break;
      }
      case "revert": {
        results.push({ reverted: await network.provider.send("evm_revert", [a.snapshot]) });
        break;
      }
      case "mine": {
        await network.provider.send("hardhat_mine", ["0x" + a.blocks.toString(16)]);
        results.push({ mined: a.blocks });
        break;
      }
    }
  }

  writeFileSync(resultsFile, JSON.stringify(results, null, 2));
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

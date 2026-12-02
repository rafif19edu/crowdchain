import { ethers, network } from "hardhat";
import { writeFileSync, mkdirSync } from "fs";
import { createHash } from "crypto";

/**
 * Real receipts for stage S3 tests (tests/Fixtures/chain/s3.json):
 * a funded project, stage 0 released, then its proof hash recorded.
 * Usage: npx hardhat run scripts/s3-fixtures.ts
 */
async function main() {
  const [admin, fundraiser, donor] = await ethers.getSigners();
  const escrow = await (await ethers.getContractFactory("CrowdChainEscrow")).deploy(admin.address);
  await escrow.waitForDeployment();
  const E = (n: string) => ethers.parseEther(n);
  const now = (await ethers.provider.getBlock("latest"))!.timestamp;
  const proofHash = "0x" + createHash("sha256").update("fixture-proof").digest("hex");

  const rpc = async (hash: string) => {
    const receipt = await network.provider.send("eth_getTransactionReceipt", [hash]);
    const block = await network.provider.send("eth_getBlockByNumber", [receipt.blockNumber, false]);
    return { hash, receipt, block: { number: block.number, timestamp: block.timestamp } };
  };

  const out: Record<string, unknown> = { contract: await escrow.getAddress(), fundraiser: fundraiser.address, donor: donor.address, proofHash };
  await (await escrow.createCampaign(1, fundraiser.address, 0, now + 30 * 86400, [E("0.3"), E("0.4"), E("0.3")], [], "0x" + "ab".repeat(32))).wait();
  await (await escrow.connect(donor).donate(1, { value: E("1") })).wait();
  out.release0 = await rpc((await escrow.releaseStage(1, 0)).hash);
  out.proof0 = await rpc((await escrow.recordProof(1, 0, proofHash)).hash);

  mkdirSync("../tests/Fixtures/chain", { recursive: true });
  writeFileSync("../tests/Fixtures/chain/s3.json", JSON.stringify(out, null, 2) + "\n");
  console.log("wrote tests/Fixtures/chain/s3.json");
}

main().catch((e) => { console.error(e); process.exitCode = 1; });

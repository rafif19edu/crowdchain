import { ethers, network } from "hardhat";
import { writeFileSync, mkdirSync } from "fs";

/**
 * Produces real JSON-RPC receipts, blocks and logs for the Laravel tests
 * (tests/Fixtures/chain). Runs on the in-process Hardhat network.
 * Usage: npx hardhat run scripts/s2-fixtures.ts
 */
async function main() {
  const [admin, fundraiser, donorA, donorB] = await ethers.getSigners();
  const escrow = await (await ethers.getContractFactory("CrowdChainEscrow")).deploy(admin.address);
  await escrow.waitForDeployment();
  const address = await escrow.getAddress();
  const E = (n: string) => ethers.parseEther(n);
  const docs = "0x" + "ab".repeat(32);
  const now = (await ethers.provider.getBlock("latest"))!.timestamp;

  const out: Record<string, unknown> = { contract: address, admin: admin.address, fundraiser: fundraiser.address, donorA: donorA.address, donorB: donorB.address };
  const rpc = async (hash: string) => {
    const receipt = await network.provider.send("eth_getTransactionReceipt", [hash]);
    const block = await network.provider.send("eth_getBlockByNumber", [receipt.blockNumber, false]);
    return { hash, receipt, block: { number: block.number, timestamp: block.timestamp } };
  };

  // Project campaign #1: 3 stages, goal 1.0 ETH, deadline in 30 days.
  const deadline = now + 30 * 86400;
  out.createProject = { deadline, ...(await rpc((await escrow.createCampaign(1, fundraiser.address, 0, deadline, [E("0.3"), E("0.4"), E("0.3")], [], docs)).hash)) };
  out.donateA = await rpc((await escrow.connect(donorA).donate(1, { value: E("0.25") })).hash);
  out.donateFunds = await rpc((await escrow.connect(donorB).donate(1, { value: E("0.75") })).hash); // reaches goal -> CampaignFunded

  // Project campaign #2: extended.
  out.createProject2 = await rpc((await escrow.createCampaign(2, fundraiser.address, 0, deadline, [E("1")], [], docs)).hash);
  out.extend = await rpc((await escrow.extendDeadline(2, deadline + 30 * 86400)).hash);

  // Weekly campaign #3: 4 weeks x 0.1 ETH.
  const times = [1, 2, 3, 4].map((w) => now + w * 7 * 86400);
  out.createWeekly = { times, ...(await rpc((await escrow.createCampaign(3, fundraiser.address, 1, times[3], Array(4).fill(E("0.1")), times, docs)).hash)) };


  mkdirSync("../tests/Fixtures/chain", { recursive: true });
  writeFileSync("../tests/Fixtures/chain/s2.json", JSON.stringify(out, null, 2) + "\n");
  console.log("wrote tests/Fixtures/chain/s2.json for contract", address);
}

main().catch((e) => { console.error(e); process.exitCode = 1; });

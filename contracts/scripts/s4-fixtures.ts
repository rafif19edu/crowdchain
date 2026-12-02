import { ethers, network } from "hardhat";
import { writeFileSync, mkdirSync } from "fs";

/**
 * Real receipts for stage S4 tests (tests/Fixtures/chain/s4.json).
 *  #1 project funded -> M1 released + proof -> M2 released -> cancelled -> donor A refund
 *  #2 project below M1 -> deadline passes -> finalize (Refunding)
 *  #3 weekly 4 x 0.1 -> week 0 released + proof -> week 1 unfunded
 *  #4 project 1 stage -> released + proof -> Completed
 *  pause / unpause
 * Usage: npx hardhat run scripts/s4-fixtures.ts
 */
async function main() {
  const [admin, fundraiser, donorA, donorB] = await ethers.getSigners();
  const escrow = await (await ethers.getContractFactory("CrowdChainEscrow")).deploy(admin.address);
  await escrow.waitForDeployment();
  const E = (n: string) => ethers.parseEther(n);
  const H = (s: string) => ethers.keccak256(ethers.toUtf8Bytes(s));
  const docs = "0x" + "ab".repeat(32);
  const now = async () => (await ethers.provider.getBlock("latest"))!.timestamp;
  const travelTo = async (t: number) => { await network.provider.send("evm_setNextBlockTimestamp", [t]); await network.provider.send("evm_mine", []); };
  const rpc = async (hash: string) => {
    const receipt = await network.provider.send("eth_getTransactionReceipt", [hash]);
    const block = await network.provider.send("eth_getBlockByNumber", [receipt.blockNumber, false]);
    return { hash, receipt, block: { number: block.number, timestamp: block.timestamp } };
  };
  const tx = async (p: Promise<{ hash: string; wait: () => Promise<unknown> }>) => { const t = await p; await t.wait(); return rpc(t.hash); };

  const out: Record<string, unknown> = { contract: await escrow.getAddress(), admin: admin.address, fundraiser: fundraiser.address, donorA: donorA.address, donorB: donorB.address };
  const t0 = await now();

  // #1
  out.create1 = await tx(escrow.createCampaign(1, fundraiser.address, 0, t0 + 30 * 86400, [E("0.3"), E("0.4"), E("0.3")], [], docs));
  out.donate1A = await tx(escrow.connect(donorA).donate(1, { value: E("0.6") }));
  out.donate1B = await tx(escrow.connect(donorB).donate(1, { value: E("0.4") }));
  out.release1_0 = await tx(escrow.releaseStage(1, 0));
  out.proof1_0 = await tx(escrow.recordProof(1, 0, H("proof-1-0")));
  out.release1_1 = await tx(escrow.releaseStage(1, 1));
  out.cancel1 = await tx(escrow.cancelCampaign(1));
  out.refund1A = await tx(escrow.connect(donorA).claimRefund(1));

  // #2 (deadline in 10 days, raised below M1)
  const d2 = t0 + 10 * 86400;
  out.create2 = await tx(escrow.createCampaign(2, fundraiser.address, 0, d2, [E("0.5"), E("0.5")], [], docs));
  out.donate2A = await tx(escrow.connect(donorA).donate(2, { value: E("0.2") }));

  // #3 weekly
  const times = [1, 2, 3, 4].map((w) => t0 + w * 7 * 86400);
  out.create3 = { times, ...(await tx(escrow.createCampaign(3, fundraiser.address, 1, times[3], Array(4).fill(E("0.1")), times, docs))) };
  out.donate3B = await tx(escrow.connect(donorB).donate(3, { value: E("0.15") }));

  // #4 single-stage project funded immediately
  out.create4 = await tx(escrow.createCampaign(4, fundraiser.address, 0, t0 + 30 * 86400, [E("0.2")], [], docs));
  out.donate4A = await tx(escrow.connect(donorA).donate(4, { value: E("0.2") }));
  out.release4_0 = await tx(escrow.releaseStage(4, 0));
  out.proof4_0 = await tx(escrow.recordProof(4, 0, H("proof-4-0")));

  // time passes: #2 deadline, weekly week 0 and week 1
  await travelTo(times[0]);
  out.release3_0 = await tx(escrow.releaseStage(3, 0));
  out.proof3_0 = await tx(escrow.recordProof(3, 0, H("proof-3-0")));
  await travelTo(times[1]);
  out.unfunded3_1 = await tx(escrow.markUnfunded(3, 1));
  out.finalize2 = await tx(escrow.finalize(2));

  out.pause = await tx(escrow.pause());
  out.unpause = await tx(escrow.unpause());

  mkdirSync("../tests/Fixtures/chain", { recursive: true });
  writeFileSync("../tests/Fixtures/chain/s4.json", JSON.stringify(out, null, 2) + "\n");
  console.log("wrote tests/Fixtures/chain/s4.json");
}

main().catch((e) => { console.error(e); process.exitCode = 1; });

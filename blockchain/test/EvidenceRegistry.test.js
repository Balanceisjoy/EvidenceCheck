import assert from "node:assert/strict";
import { test } from "node:test";
import { network } from "hardhat";

test("C01: lookup returns false, zero address and zero timestamp for an unknown digest", async (t) => {
  const connection = await network.create();
  t.after(() => connection.close());

  const { ethers } = connection;
  const registry = await ethers.deployContract("EvidenceRegistry");
  await registry.waitForDeployment();

  const digest = ethers.id("unknown report");
  const [exists, submitter, timestamp] = await registry.lookup(digest);

  assert.equal(exists, false);
  assert.equal(submitter, ethers.ZeroAddress);
  assert.equal(timestamp, 0n);
});

async function registerReport(t) {
  const connection = await network.create();
  t.after(() => connection.close());

  const { ethers } = connection;
  const [deployer, submitter] = await ethers.getSigners();
  const registry = await ethers.deployContract("EvidenceRegistry", [], deployer);
  await registry.waitForDeployment();

  const digest = ethers.id("registered report");
  const tx = await registry.connect(submitter).register(digest);
  const receipt = await tx.wait();
  return { registry, digest, submitter, deployer, receipt, ethers };
}

test("C02: a new digest registers successfully", async (t) => {
  const { receipt } = await registerReport(t);
  assert.equal(receipt.status, 1);
});

test("C03: lookup finds the registered digest", async (t) => {
  const { registry, digest } = await registerReport(t);
  const record = await registry.lookup(digest);
  assert.equal(record.exists, true);
});

test("C04: the stored submitter is the wallet that registered the digest", async (t) => {
  const { registry, digest, submitter } = await registerReport(t);
  const record = await registry.lookup(digest);
  assert.equal(record.submitter, submitter.address);
});

test("C05: the timestamp matches the registration block", async (t) => {
  const { registry, digest, receipt } = await registerReport(t);
  const block = await receipt.getBlock();
  const record = await registry.lookup(digest);
  assert.equal(record.timestamp, BigInt(block.timestamp));
});

test("C06: the same wallet cannot register a digest twice", async (t) => {
  const { registry, digest, submitter } = await registerReport(t);
  await assert.rejects(
    registry.connect(submitter).register(digest),
    /Digest already registered/,
  );
});

test("C07: a different wallet cannot register the same digest", async (t) => {
  const { registry, digest, deployer } = await registerReport(t);
  await assert.rejects(
    registry.connect(deployer).register(digest),
    /Digest already registered/,
  );
});

async function assertOriginalPreserved(registry, digest, wallet) {
  const before = await registry.lookup(digest);
  assert.equal(before.exists, true);
  await assert.rejects(
    registry.connect(wallet).register(digest),
    /Digest already registered/,
  );
  const after = await registry.lookup(digest);
  assert.equal(after.exists, before.exists);
  assert.equal(after.submitter, before.submitter);
  assert.equal(after.timestamp, before.timestamp);
}

test("C08: a retry by the same wallet preserves the original record", async (t) => {
  const { registry, digest, submitter } = await registerReport(t);
  await assertOriginalPreserved(registry, digest, submitter);
});

test("C09: a retry by another wallet preserves the original record", async (t) => {
  const { registry, digest, deployer } = await registerReport(t);
  await assertOriginalPreserved(registry, digest, deployer);
});

test("C10: distinct digests registered by the same wallet remain independent", async (t) => {
  const { registry, digest, submitter, ethers } = await registerReport(t);
  const first = await registry.lookup(digest);
  const secondDigest = ethers.id("second report");
  assert.equal((await registry.lookup(secondDigest)).exists, false);

  const tx = await registry.connect(submitter).register(secondDigest);
  const receipt = await tx.wait();
  const block = await receipt.getBlock();
  const second = await registry.lookup(secondDigest);
  assert.equal(second.exists, true);
  assert.equal(second.submitter, submitter.address);
  assert.equal(second.timestamp, BigInt(block.timestamp));
  const firstAfter = await registry.lookup(digest);
  assert.equal(firstAfter.exists, first.exists);
  assert.equal(firstAfter.submitter, first.submitter);
  assert.equal(firstAfter.timestamp, first.timestamp);
});

test("C11: the zero digest can be registered and looked up", async (t) => {
  const { registry, submitter, ethers } = await registerReport(t);
  const digest = ethers.ZeroHash;
  assert.equal((await registry.lookup(digest)).exists, false);

  const tx = await registry.connect(submitter).register(digest);
  const receipt = await tx.wait();
  const block = await receipt.getBlock();
  const record = await registry.lookup(digest);
  assert.equal(record.exists, true);
  assert.equal(record.submitter, submitter.address);
  assert.equal(record.timestamp, BigInt(block.timestamp));
});

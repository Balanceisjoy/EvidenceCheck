import assert from "node:assert/strict";
import { resolve } from "node:path";
import { test } from "node:test";
import { run } from "../scripts/deploy.js";

const args = ["--deploy-sepolia"];
const env = {
  SEPOLIA_RPC_URL: "https://rpc.invalid",
  SEPOLIA_KEYSTORE: resolve("unused.json"),
};
const pipe = { isTTY: false };

test("D01: reject missing opt-in, invalid configuration and visible password input before RPC", async () => {
  let opened = false;
  const open = () => { opened = true; };
  await assert.rejects(run([], env, pipe, open), /Explicit/);
  for (const name of Object.keys(env)) {
    await assert.rejects(run(args, { ...env, [name]: "" }, pipe, open), /Set SEPOLIA/);
  }
  await assert.rejects(run(args, { ...env, SEPOLIA_RPC_URL: "http://rpc.invalid" }, pipe, open), /HTTPS/);
  await assert.rejects(run(args, { ...env, SEPOLIA_KEYSTORE: "relative" }, pipe, open), /absolute/);
  await assert.rejects(run(args, env, { isTTY: true }, open), /private pipe/);
  assert.equal(opened, false);
});

test("D02: reject Mainnet, other networks and malformed replies before credential access", async () => {
  for (const id of ["0x1", "0x7a69", null, "11155111"]) {
    const calls = [];
    const open = () => ({
      chainId: async () => id,
      deploy: () => calls.push("deploy"),
      close: () => calls.push("close"),
    });
    await assert.rejects(run(args, env, pipe, open), /Expected Ethereum Sepolia/);
    assert.deepEqual(calls, ["close"]);
  }
});

test("D03: suppress sensitive RPC and signing errors", async () => {
  for (const step of ["chainId", "deploy"]) {
    const open = () => ({
      chainId: async () => "0xaa36a7",
      [step]: async () => { throw new Error("sensitive detail"); },
      close() {},
    });
    await assert.rejects(run(args, env, pipe, open), (error) => {
      assert.doesNotMatch(error.message, /sensitive detail/);
      assert.match(error.message, step === "chainId" ? /Cannot verify/ : /Deployment failed/);
      return true;
    });
  }
});

test("D04: simulated Sepolia receipts only report an address after successful confirmation", async () => {
  for (const status of [0, 1]) {
    const output = [];
    const tx = {
      hash: "mock-hash",
      wait: async (count) => {
        assert.equal(count, 1);
        return { status, contractAddress: "mock-address", blockNumber: 42 };
      },
    };
    const open = () => ({
      chainId: async () => "0xaa36a7",
      deploy: async () => ({ deploymentTransaction: () => tx }),
      close() {},
    });
    const result = run(args, env, pipe, open, (...values) => output.push(values));
    if (status === 1) await result;
    else await assert.rejects(result, /Check the transaction/);
    const expected = [["Transaction:", "mock-hash"]];
    if (status === 1) expected.push(["Contract:", "mock-address", "Block:", 42]);
    assert.deepEqual(output, expected);
  }
});

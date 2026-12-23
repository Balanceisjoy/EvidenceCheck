import { readFile } from "node:fs/promises";
import { isAbsolute } from "node:path";
import { text } from "node:stream/consumers";

const SEPOLIA = 11155111n;

async function connect(url) {
  const { ContractFactory, JsonRpcProvider, Wallet } = await import("ethers");
  const provider = new JsonRpcProvider(url, SEPOLIA, { staticNetwork: true });

  return {
    // Query the endpoint directly. getNetwork() would return the pinned network.
    chainId: () => provider.send("eth_chainId", []),
    close: () => provider.destroy(),
    async deploy(path, input) {
      const artifact = new URL("../artifacts/contracts/EvidenceRegistry.sol/EvidenceRegistry.json", import.meta.url);
      const { abi, bytecode } = JSON.parse(await readFile(artifact, "utf8"));
      const encrypted = await readFile(path, "utf8");
      const password = (await text(input)).replace(/\r?\n$/, "");
      if (!password) throw new Error();
      const signer = (await Wallet.fromEncryptedJson(encrypted, password)).connect(provider);
      const factory = new ContractFactory(abi, bytecode, signer);
      return factory.deploy({ chainId: SEPOLIA });
    },
  };
}

export async function run(args, env, input, open = connect, log = console.log) {
  if (args.length !== 1 || args[0] !== "--deploy-sepolia") {
    throw new Error("Explicit --deploy-sepolia argument required.");
  }
  const { SEPOLIA_RPC_URL: url, SEPOLIA_KEYSTORE: path } = env;
  if (!url || !path) throw new Error("Set SEPOLIA_RPC_URL and SEPOLIA_KEYSTORE.");
  if (!URL.canParse(url) || new URL(url).protocol !== "https:" || !isAbsolute(path)) {
    throw new Error("Use an HTTPS RPC URL and an absolute keystore path.");
  }
  if (input.isTTY) throw new Error("Supply the password through a private pipe.");

  let connection;
  let failure = "Cannot verify the Sepolia RPC network.";
  try {
    connection = await open(url);
    if (await connection.chainId() !== `0x${SEPOLIA.toString(16)}`) {
      failure = "Expected Ethereum Sepolia (11155111).";
      throw new Error();
    }
    failure = "Deployment failed. Check account activity before retrying.";
    const registry = await connection.deploy(path, input);
    const tx = registry.deploymentTransaction();
    failure = "Check the transaction before retrying.";
    log("Transaction:", tx.hash);
    const receipt = await tx.wait(1);
    if (receipt?.status !== 1 || !receipt.contractAddress) throw new Error();
    log("Contract:", receipt.contractAddress, "Block:", receipt.blockNumber);
  } catch {
    // RPC and keystore errors can contain sensitive values.
    throw new Error(failure);
  } finally {
    connection?.close();
  }
}

if (import.meta.main) {
  try {
    await run(process.argv.slice(2), process.env, process.stdin);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

import { createServer } from "node:http";
import { getHistoricalTokenDecimals } from "./archiveRpc.js";
import { getTransactionData, isTokenContract } from "./etherscan.js";

const host = "127.0.0.1";
const port = 3001;

function sendJson(response, status, body) {
  const json = JSON.stringify(body);
  response.writeHead(status, {
    "Content-Type": "application/json",
    "Cache-Control": "no-store",
  });
  response.end(json);
}

// Preserve positions and malformed entries for the decoder without forwarding extra fields.
function publicLog(log) {
  if (log == null) return null;
  const {
    address,
    topics,
    data,
    transactionHash,
    blockHash,
    blockNumber,
    transactionIndex,
    logIndex,
    removed,
  } = log;
  return {
    address,
    topics,
    data,
    transactionHash,
    blockHash,
    blockNumber,
    transactionIndex,
    logIndex,
    removed,
  };
}

// Keep the original ETH response unless a contract is requested.
function publicEvidence({ transaction, receipt, timestamp }) {
  const {
    hash,
    chainId,
    blockNumber,
    blockHash,
    transactionIndex,
    from,
    to,
    value,
  } = transaction;
  return {
    transaction: {
      hash,
      chainId,
      blockNumber,
      blockHash,
      transactionIndex,
      from,
      to,
      value,
    },
    receipt: {
      transactionHash: receipt.transactionHash,
      chainId: receipt.chainId,
      blockNumber: receipt.blockNumber,
      blockHash: receipt.blockHash,
      transactionIndex: receipt.transactionIndex,
      from: receipt.from,
      to: receipt.to,
      contractAddress: receipt.contractAddress,
      status: receipt.status,
    },
    timestamp,
  };
}

export async function handleRequest(request, response) {
  if (request.method === "GET" && request.url === "/health") {
    return sendJson(response, 200, { status: "ok" });
  }

  const prefix = "/api/transactions/";
  if (request.method === "GET" && request.url.startsWith(prefix)) {
    const [hash, query, extra] = request.url.slice(prefix.length).split("?");
    if (!/^0x[0-9a-fA-F]{64}$/.test(hash)) {
      return sendJson(response, 400, { error: "Invalid transaction hash." });
    }

    const params = new URLSearchParams(query);
    const contract = params.get("contract");
    if (
      query !== undefined &&
      (extra !== undefined || params.size !== 1 || !isTokenContract(contract))
    ) {
      return sendJson(response, 400, {
        error: "Invalid token contract address.",
      });
    }

    try {
      const data = await getTransactionData(hash);
      if (data === null) {
        return sendJson(response, 404, {
          error: "Transaction data is currently unavailable or pending.",
        });
      }
      const evidence = publicEvidence(data);
      if (contract) {
        const logs = data.receipt.logs;
        evidence.receipt.logs = Array.isArray(logs)
          ? logs.map(publicLog)
          : logs == null
            ? null
            : {};
        if (data.receipt.status === "0x1") {
          evidence.token = await getHistoricalTokenDecimals(
            contract,
            data.transaction,
          );
        }
      }
      return sendJson(response, 200, evidence);
    } catch {
      return sendJson(response, 502, {
        error: "Could not retrieve transaction data.",
      });
    }
  }

  response.writeHead(404);
  response.end();
}

export const server = createServer(handleRequest);

if (import.meta.main) {
  server.listen(port, host, () => {
    console.log(`Server listening at http://${host}:${port}`);
  });
}

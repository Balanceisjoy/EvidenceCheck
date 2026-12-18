import { createServer } from 'node:http'
import { getTransactionData } from './etherscan.js'

const host = '127.0.0.1'
const port = 3001

function sendJson(response, status, body) {
  const json = JSON.stringify(body)
  response.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
  response.end(json)
}

// Only return the public fields used by the direct ETH verifier.
function publicEvidence({ transaction, receipt, timestamp }) {
  const { hash, chainId, blockNumber, blockHash, transactionIndex, from, to, value } = transaction
  return {
    transaction: { hash, chainId, blockNumber, blockHash, transactionIndex, from, to, value },
    receipt: {
      transactionHash: receipt.transactionHash,
      chainId: receipt.chainId,
      blockNumber: receipt.blockNumber,
      blockHash: receipt.blockHash,
      transactionIndex: receipt.transactionIndex,
      from: receipt.from,
      to: receipt.to,
      contractAddress: receipt.contractAddress,
      status: receipt.status
    },
    timestamp
  }
}

export const server = createServer(async (request, response) => {
  if (request.method === 'GET' && request.url === '/health') {
    return sendJson(response, 200, { status: 'ok' })
  }

  const prefix = '/api/transactions/'
  if (request.method === 'GET' && request.url.startsWith(prefix)) {
    const hash = request.url.slice(prefix.length)
    if (!/^0x[0-9a-fA-F]{64}$/.test(hash)) {
      return sendJson(response, 400, { error: 'Invalid transaction hash.' })
    }

    try {
      const data = await getTransactionData(hash)
      if (data === null) {
        return sendJson(response, 404, { error: 'Transaction data is currently unavailable or pending.' })
      }
      return sendJson(response, 200, publicEvidence(data))
    } catch {
      return sendJson(response, 502, { error: 'Could not retrieve transaction data.' })
    }
  }

  response.writeHead(404)
  response.end()
})

if (import.meta.main) {
  server.listen(port, host, () => {
    console.log(`Server listening at http://${host}:${port}`)
  })
}

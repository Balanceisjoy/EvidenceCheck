import { isTokenContract } from './etherscan.js'

class ArchiveRequestError extends Error {}

function isHash(value) {
  return typeof value === 'string' && /^0x[0-9a-f]{64}$/i.test(value)
}

function quantity(value) {
  return typeof value === 'string' && /^0x[0-9a-f]{1,64}$/i.test(value) ? BigInt(value) : null
}

async function rpc(url, id, method, params) {
  try {
    const response = await fetch(url, {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(10000),
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id, method, params })
    })
    if (!response.ok) throw new Error()
    const body = await response.json()
    if (body?.jsonrpc !== '2.0' || body.id !== id) return null
    if (body.error != null) {
      // Reverts, unsupported block selectors and unavailable state cannot prove precision.
      if ([3, -32601, -32602, -32001].includes(body.error.code) ||
          /missing trie node|historical state|state .*not available|(?:header|block) not found|execution reverted|not canonical/i.test(body.error.message)) {
        return null
      }
      throw new Error()
    }
    return body.result
  } catch {
    // Transport errors and provider messages can contain credentials.
    throw new ArchiveRequestError('Archive RPC request failed')
  }
}

async function decimalsAt(url, id, contract, blockHash) {
  const result = await rpc(url, id, 'eth_call', [
    { to: contract, data: '0x313ce567' },
    { blockHash, requireCanonical: true }
  ])
  return typeof result === 'string' && /^0x0{62}[0-9a-f]{2}$/i.test(result)
    ? Number(BigInt(result)) : null
}

export async function getHistoricalTokenDecimals(contract, tx) {
  if (!isTokenContract(contract)) throw new TypeError('Invalid token contract address')
  const metadata = { contract, source: 'Ethereum Archive RPC', decimals: null, verified: false }
  const endpoint = process.env.ETHEREUM_ARCHIVE_RPC_URL?.trim()
  if (!endpoint) return { ...metadata, reason: 'Archive RPC is not configured.' }
  const url = URL.parse(endpoint)
  if (url?.protocol !== 'https:') throw new Error('Invalid archive RPC configuration')
  const alchemy = url.hostname === 'eth-mainnet.g.alchemy.com'
  if (alchemy) metadata.source = 'Alchemy Ethereum Archive RPC'
  try {
    return await readPrecision(url, metadata, tx)
  } catch (error) {
    if (!alchemy || !(error instanceof ArchiveRequestError)) throw error
    return { ...metadata, reason: 'Historical precision unavailable.' }
  }
}

async function readPrecision(url, metadata, tx) {
  const { contract } = metadata
  const unavailable = reason => ({ ...metadata, reason })
  const height = quantity(tx?.blockNumber)
  const index = quantity(tx?.transactionIndex)
  if (quantity(tx?.chainId) !== 1n || !height || index === null || !isHash(tx.hash) || !isHash(tx.blockHash)) {
    return unavailable('Invalid Mainnet transaction reference.')
  }
  if (quantity(await rpc(url, 1, 'eth_chainId', [])) !== 1n) {
    return unavailable('Archive RPC did not confirm Ethereum Mainnet.')
  }

  const blockNumber = '0x' + height.toString(16)
  const block = await rpc(url, 2, 'eth_getBlockByNumber', [blockNumber, false])
  if (quantity(block?.number) !== height || !isHash(block.hash) ||
      block.hash.toLowerCase() !== tx.blockHash.toLowerCase() ||
      !isHash(block.parentHash) || block.parentHash.toLowerCase() === block.hash.toLowerCase() ||
      !Array.isArray(block.transactions) || !isHash(block.transactions[index]) ||
      block.transactions[index].toLowerCase() !== tx.hash.toLowerCase()) {
    return unavailable('Archive block or transaction reference could not be confirmed.')
  }

  // The checked block header identifies its immediate parent. Never substitute latest.
  const parentDecimals = await decimalsAt(url, 3, contract, block.parentHash)
  const blockDecimals = await decimalsAt(url, 4, contract, block.hash)
  Object.assign(metadata, {
    chainId: '0x1', method: 'eth_call', stateReference: 'endOfBlock',
    blockNumber, blockHash: block.hash, blockDecimals,
    parentBlockNumber: '0x' + (height - 1n).toString(16), parentBlockHash: block.parentHash, parentDecimals,
    limitation: 'Matching block-end values cannot exclude changes during transaction execution.'
  })
  if (parentDecimals === null || blockDecimals === null) {
    return unavailable('Token precision unavailable at one or both block boundaries.')
  }
  if (parentDecimals !== blockDecimals) return unavailable('Token precision differs between blocks.')
  return { ...metadata, decimals: blockDecimals, verified: true }
}

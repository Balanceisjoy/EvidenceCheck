async function request(action, params) {
  const apiKey = process.env.ETHERSCAN_API_KEY?.trim()
  if (!apiKey) {
    throw new Error('ETHERSCAN_API_KEY is missing')
  }

  const url = new URL('https://api.etherscan.io/v2/api')
  url.searchParams.set('chainid', '1')
  url.searchParams.set('module', 'proxy')
  url.searchParams.set('action', action)
  for (const [name, value] of Object.entries(params)) {
    url.searchParams.set(name, value)
  }
  url.searchParams.set('apikey', apiKey)

  let response
  try {
    response = await fetch(url, { signal: AbortSignal.timeout(10000) })
  } catch {
    throw new Error('Etherscan request failed or timed out')
  }

  if (!response.ok) {
    throw new Error(`Etherscan returned HTTP ${response.status}`)
  }

  let data
  try {
    data = await response.json()
  } catch {
    throw new Error('Could not read Etherscan JSON')
  }

  if (data?.status === '0' && typeof data.result === 'string' && /rate limit/i.test(data.result)) {
    throw new Error('Etherscan rate limit reached')
  }
  if (data?.status === '0' || data?.error) {
    throw new Error('Etherscan reported an API error')
  }

  if (data?.result === undefined) {
    throw new Error('Missing Etherscan result')
  }
  const result = data.result
  if (result?.chainId !== undefined && (!isHexQuantity(result.chainId) || BigInt(result.chainId) !== 1n)) {
    throw new Error('Invalid or non-Mainnet chain ID')
  }
  return result
}

export function isTokenContract(value) {
  return typeof value === 'string' && /^0x[0-9a-fA-F]{40}$/.test(value)
}

function checkHash(actual, expected, label = 'transaction hash') {
  if (typeof actual !== 'string' || !/^0x[0-9a-f]{64}$/i.test(actual)) {
    throw new Error(`Missing or invalid ${label}`)
  }
  if (typeof expected !== 'string' || actual.toLowerCase() !== expected.toLowerCase()) {
    throw new Error(`Mismatched ${label}`)
  }
}

export async function getTransactionByHash(hash) {
  const transaction = await request('eth_getTransactionByHash', { txhash: hash })
  if (transaction === null) return null

  checkHash(transaction.hash, hash)
  if (transaction.blockNumber !== null && transaction.chainId === undefined) {
    throw new Error('Missing transaction chain ID')
  }
  return transaction
}

export async function getTransactionReceipt(hash) {
  const receipt = await request('eth_getTransactionReceipt', { txhash: hash })
  if (receipt === null) return null

  checkHash(receipt.transactionHash, hash)
  if (receipt.blockNumber === null) return null
  if (!isHexQuantity(receipt.blockNumber) || !['0x0', '0x1'].includes(receipt.status)) {
    throw new Error('Invalid receipt block number or status')
  }
  return receipt
}

function isHexQuantity(value) {
  return typeof value === 'string' && /^0x[0-9a-f]+$/i.test(value)
}

async function getBlock(blockNumber) {
  if (blockNumber === null) return null
  if (!isHexQuantity(blockNumber)) {
    throw new Error('Expected a hexadecimal block number')
  }

  const block = await request('eth_getBlockByNumber', { tag: blockNumber, boolean: 'false' })
  if (block === null) return null
  if (!isHexQuantity(block.number) || BigInt(block.number) !== BigInt(blockNumber)) {
    throw new Error('Missing or mismatched block number')
  }
  return block
}

function readTimestamp(block) {
  if (!isHexQuantity(block.timestamp)) {
    throw new Error('Invalid block timestamp')
  }

  const date = new Date(Number(block.timestamp) * 1000)
  if (Number.isNaN(date.getTime())) {
    throw new Error('Block timestamp out of range')
  }
  return date.toISOString()
}

export async function getBlockTimestamp(blockNumber) {
  const block = await getBlock(blockNumber)
  return block === null ? null : readTimestamp(block)
}

export async function getTransactionData(hash) {
  const transaction = await getTransactionByHash(hash)
  if (transaction === null || transaction.blockNumber === null) return null

  const receipt = await getTransactionReceipt(hash)
  if (receipt === null) return null
  if (!isHexQuantity(transaction.blockNumber) || BigInt(transaction.blockNumber) !== BigInt(receipt.blockNumber)) {
    throw new Error('Missing or mismatched transaction block number')
  }
  checkHash(receipt.blockHash, transaction.blockHash, 'receipt block hash')

  const index = transaction.transactionIndex
  if (!isHexQuantity(index) || !isHexQuantity(receipt.transactionIndex) ||
      BigInt(index) !== BigInt(receipt.transactionIndex)) {
    throw new Error('Missing or mismatched transaction index')
  }

  const block = await getBlock(transaction.blockNumber)
  if (block === null) return null
  checkHash(block.hash, transaction.blockHash, 'block hash')
  if (!Array.isArray(block.transactions) || BigInt(index) >= BigInt(block.transactions.length)) {
    throw new Error('Missing transaction at block index')
  }
  checkHash(block.transactions[Number(index)], hash)
  return { transaction, receipt, timestamp: readTimestamp(block) }
}

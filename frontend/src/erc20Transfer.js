// Keccak-256 of Transfer(address,address,uint256).
const transferTopic = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef'
const address = /^0x[0-9a-fA-F]{40}$/
const word = /^0x[0-9a-fA-F]{64}$/
const indexedAddress = /^0x0{24}[0-9a-fA-F]{40}$/
const quantity = /^0x(0|[1-9a-fA-F][0-9a-fA-F]{0,63})$/

function matches(value, pattern) {
  return typeof value === 'string' && pattern.test(value)
}

function decodeLog(log, contract) {
  if (log == null) return { kind: 'missing' }
  if (!matches(log.address, address)) return { kind: 'malformed', field: 'address' }
  if (log.address.toLowerCase() !== contract) return { kind: 'unrelated' }

  const { topics, data } = log
  if (!Array.isArray(topics) || !matches(topics[0], word)) {
    return { kind: 'malformed', field: 'topics' }
  }
  if (topics[0].toLowerCase() !== transferTopic) return { kind: 'unrelated' }
  if (topics.length !== 3 || !matches(topics[1], indexedAddress) ||
      !matches(topics[2], indexedAddress)) {
    return { kind: 'malformed', field: 'topics' }
  }
  if (!matches(data, word)) return { kind: 'malformed', field: 'data' }
  if (log.removed !== undefined && log.removed !== false) {
    return { kind: 'malformed', field: 'removed' }
  }

  for (const field of ['transactionHash', 'blockHash']) {
    if (!matches(log[field], word)) return { kind: 'malformed', field }
  }
  for (const field of ['blockNumber', 'transactionIndex', 'logIndex']) {
    if (!matches(log[field], quantity)) return { kind: 'malformed', field }
  }

  return {
    kind: 'transfer',
    contract: log.address,
    sender: '0x' + topics[1].slice(-40),
    recipient: '0x' + topics[2].slice(-40),
    amountBaseUnits: BigInt(data).toString(),
    transactionHash: log.transactionHash,
    blockHash: log.blockHash,
    blockNumber: log.blockNumber,
    transactionIndex: log.transactionIndex,
    logIndex: log.logIndex
  }
}

// Keep one result per input position, including gaps and undecodable evidence.
export function decodeTransferLogs(logs, contract) {
  if (!matches(contract, address)) throw new TypeError('Invalid token contract address')
  if (logs == null) return { status: 'missing', entries: [] }
  if (!Array.isArray(logs)) return { status: 'malformed', entries: [] }

  const target = contract.toLowerCase()
  const entries = Array.from(logs, log => decodeLog(log, target))
  const incomplete = entries.some(entry => entry.kind === 'missing' || entry.kind === 'malformed')
  return { status: incomplete ? 'incomplete' : 'complete', entries }
}

import { getAddress, isAddress, isHexString } from 'ethers'
import { abi, chainId, registry } from './registry.js'
import { SEPOLIA } from './wallet.js'

const publicNode = readSepolia.bind(null, 'https://ethereum-sepolia-rpc.publicnode.com')
const drpc = readSepolia.bind(null, 'https://sepolia.drpc.org')

async function readSepolia(url, method, params = []) {
  const response = await fetch(url, {
    method: 'POST', credentials: 'omit', redirect: 'error',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
    signal: AbortSignal.timeout(12000)
  })
  if (!response.ok) throw new Error()
  const body = await response.json()
  if (body.jsonrpc !== '2.0' || body.id !== 1 || body.error || !Object.hasOwn(body, 'result')) {
    throw new Error()
  }
  return body.result
}

// An explicit reader pins nested checks and offline tests to one provider.
export async function verifySepolia(verify, rpc, canRetry) {
  const result = await verify(rpc ?? publicNode)
  if (rpc || !canRetry(result)) return result
  return verify(drpc)
}

export function checkRegistration(submission, rpc) {
  return verifySepolia(reader => confirmWithReader(submission, reader), rpc,
    result => result.status === 'unavailable')
}

// Check each available identifier before deciding that evidence is incomplete.
function blockConflict(receipt, hash, number) {
  return (hash != null && receipt.blockHash != null && hash !== receipt.blockHash) ||
    (number != null && receipt.blockNumber != null && number !== receipt.blockNumber)
}

async function confirmWithReader({ transactionHash, digest, sender, expectedTimestamp }, rpc) {
  try {
    if (await rpc('eth_chainId') !== chainId) return { status: 'unavailable' }
    const receipt = await rpc('eth_getTransactionReceipt', [transactionHash])
    const hash = transactionHash.toLowerCase()
    if (receipt) {
      if (receipt.to === null ||
          (receipt.transactionHash != null && (!isHexString(receipt.transactionHash, 32) ||
            receipt.transactionHash.toLowerCase() !== hash)) ||
          (receipt.to != null && (!isAddress(receipt.to) || getAddress(receipt.to) !== registry)) ||
          (receipt.from != null && (!isAddress(receipt.from) || getAddress(receipt.from) !== sender))) {
        return { status: 'mismatch' }
      }
      if (receipt.status === '0x0') return { status: 'failed' }
    }

    const tx = await rpc('eth_getTransactionByHash', [transactionHash])
    if (!tx) return { status: 'unavailable' }
    if (receipt && blockConflict(receipt, tx.blockHash, tx.blockNumber)) return { status: 'mismatch' }
    // Contract creation has no destination and cannot be a direct registry call.
    if (tx.to === null) return { status: 'mismatch' }
    if (tx.hash.toLowerCase() !== hash || tx.chainId !== chainId ||
        getAddress(tx.to) !== registry || getAddress(tx.from) !== sender ||
        tx.input.toLowerCase() !== abi.encodeFunctionData('register', [digest])) {
      return { status: 'mismatch' }
    }
    if (receipt === null) {
      return { status: tx.blockNumber === null ? 'pending' : 'unavailable' }
    }
    if (receipt.transactionHash == null || receipt.to == null || receipt.from == null ||
        receipt.status !== '0x1' || !isHexString(receipt.blockHash, 32) ||
        !/^0x[0-9a-f]+$/i.test(receipt.blockNumber) ||
        tx.blockHash == null || tx.blockNumber == null) return { status: 'unavailable' }

    const block = await rpc('eth_getBlockByNumber', [receipt.blockNumber, false])
    if (!block) return { status: 'unavailable' }
    if (blockConflict(receipt, block.hash, block.number)) return { status: 'mismatch' }
    if (block.hash == null || block.number == null ||
        !/^0x[0-9a-f]+$/i.test(block.timestamp)) return { status: 'unavailable' }
    const data = abi.encodeFunctionData('lookup', [digest])
    const result = await rpc('eth_call', [{ to: registry, data }, receipt.blockNumber])
    const [exists, submitter, timestamp] = abi.decodeFunctionResult('lookup', result)
    if (!exists || submitter !== sender || timestamp !== BigInt(block.timestamp) ||
        (expectedTimestamp !== undefined && timestamp !== expectedTimestamp)) {
      return { status: 'mismatch' }
    }
    return {
      status: 'confirmed',
      reference: { chainId: Number(SEPOLIA), contractAddress: registry, digest, transactionHash }
    }
  } catch {
    return { status: 'unavailable' }
  }
}

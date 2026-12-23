import { getAddress, isHexString } from 'ethers'
import { abi, chainId, registry } from './registry.js'
import { SEPOLIA } from './wallet.js'

export async function readSepolia(method, params = []) {
  const response = await fetch('https://ethereum-sepolia-rpc.publicnode.com', {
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

// Use only the captured submission and the fixed Sepolia reader, never the active wallet.
export async function checkRegistration({ transactionHash, digest, sender, expectedTimestamp }, rpc = readSepolia) {
  try {
    if (await rpc('eth_chainId') !== chainId) return { status: 'unavailable' }
    const receipt = await rpc('eth_getTransactionReceipt', [transactionHash])
    const tx = await rpc('eth_getTransactionByHash', [transactionHash])
    if (!tx) return { status: 'unavailable' }
    // Contract creation has no destination and cannot be a direct registry call.
    if (tx.to === null || receipt?.to === null) return { status: 'mismatch' }
    const hash = transactionHash.toLowerCase()
    if (tx.hash.toLowerCase() !== hash || tx.chainId !== chainId ||
        getAddress(tx.to) !== registry || getAddress(tx.from) !== sender ||
        tx.input.toLowerCase() !== abi.encodeFunctionData('register', [digest])) {
      return { status: 'mismatch' }
    }
    if (receipt === null) {
      return { status: tx.blockNumber === null ? 'pending' : 'unavailable' }
    }
    if (receipt.transactionHash.toLowerCase() !== hash || getAddress(receipt.to) !== registry ||
        getAddress(receipt.from) !== sender || receipt.blockHash !== tx.blockHash ||
        receipt.blockNumber !== tx.blockNumber) return { status: 'mismatch' }
    if (receipt.status === '0x0') return { status: 'failed' }
    if (receipt.status !== '0x1' || !isHexString(receipt.blockHash, 32) ||
        !/^0x[0-9a-f]+$/i.test(receipt.blockNumber)) return { status: 'unavailable' }

    const block = await rpc('eth_getBlockByNumber', [receipt.blockNumber, false])
    if (!block || block.hash !== receipt.blockHash || block.number !== receipt.blockNumber ||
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

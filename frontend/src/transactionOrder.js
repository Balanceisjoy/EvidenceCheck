import { sameHex, usableEvidence } from './directEvidence.js'

function hasLinkedEvidence(evidence) {
  const { transaction, receipt, timestamp } = evidence ?? {}
  const hash = transaction?.hash
  return typeof hash === 'string' && /^0x[0-9a-f]{64}$/i.test(hash) &&
    usableEvidence(hash, transaction, receipt, timestamp)
}

// Compare two B02 results. Only a consistent reverse order returns false.
export function compareTransactionOrder(first, second) {
  if (!hasLinkedEvidence(first) || !hasLinkedEvidence(second)) return null
  const a = first.transaction
  const b = second.transaction
  if (sameHex(a.hash, b.hash)) return null

  const firstBlock = BigInt(a.blockNumber)
  const secondBlock = BigInt(b.blockNumber)
  const sameHash = sameHex(a.blockHash, b.blockHash)
  if (firstBlock === secondBlock) {
    if (!sameHash || first.timestamp !== second.timestamp) return null
    const firstIndex = BigInt(a.transactionIndex)
    const secondIndex = BigInt(b.transactionIndex)
    if (firstIndex === secondIndex) return null
    return firstIndex < secondIndex
  }

  // Validated UTC timestamps must increase strictly with block height.
  if (sameHash || first.timestamp === second.timestamp) return null
  const forward = firstBlock < secondBlock
  if (forward !== (Date.parse(first.timestamp) < Date.parse(second.timestamp))) return null
  return forward
}

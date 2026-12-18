import { utcTime, validateClaim } from './validation.js'

function ethToWei(amount) {
  const [whole, fraction = ''] = amount.split('.')
  return BigInt(whole + fraction.padEnd(18, '0'))
}

function sameHex(left, right) {
  return typeof left === 'string' && typeof right === 'string' &&
    left.toLowerCase() === right.toLowerCase()
}

function isAddress(value) {
  return typeof value === 'string' && /^0x[0-9a-f]{40}$/i.test(value)
}

function isQuantity(value) {
  return typeof value === 'string' && /^0x(0|[1-9a-f][0-9a-f]{0,63})$/i.test(value)
}

function sameNumber(left, right) {
  const valid = value => typeof value === 'string' && /^0x[0-9a-f]{1,64}$/i.test(value)
  return valid(left) && valid(right) && BigInt(left) === BigInt(right)
}

function consistentRecipient(tx, receipt) {
  // A null destination alone does not confirm contract creation.
  if (tx.to === null) {
    return receipt.to === null && receipt.status === '0x1' && isAddress(receipt.contractAddress)
  }
  if (!isAddress(tx.to) || receipt.contractAddress != null) return false
  return receipt.to === undefined || sameHex(receipt.to, tx.to)
}

// Accept only a complete, linked B02 result before comparing claim details.
function usableEvidence(hash, tx, receipt, timestamp) {
  if (!sameHex(tx?.hash, hash) || !sameHex(receipt?.transactionHash, hash)) return false
  if (!sameNumber(tx.chainId, '0x1')) return false
  if (receipt.chainId !== undefined && !sameNumber(receipt.chainId, tx.chainId)) return false
  if (!sameHex(tx.blockHash, receipt.blockHash) || !/^0x[0-9a-f]{64}$/i.test(tx.blockHash)) return false
  for (const field of ['blockNumber', 'transactionIndex']) {
    if (!sameNumber(tx[field], receipt[field])) return false
  }

  if (!isAddress(tx.from) || !consistentRecipient(tx, receipt) || !isQuantity(tx.value)) return false
  if (receipt.from !== undefined && !sameHex(receipt.from, tx.from)) return false
  if (!['0x0', '0x1'].includes(receipt.status)) return false

  if (typeof timestamp !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.000Z$/.test(timestamp)) return false
  const date = new Date(timestamp)
  return !Number.isNaN(date.getTime()) && date.toISOString() === timestamp
}

export function verifyDirectEth(claim, evidence) {
  if (claim?.type !== 'direct' || claim.asset !== 'ETH' || Object.keys(validateClaim(claim)).length) {
    throw new TypeError('Expected a valid direct ETH claim')
  }

  const { transaction, receipt, timestamp } = evidence ?? {}
  if (!usableEvidence(claim.hash, transaction, receipt, timestamp)) {
    return {
      outcome: 'Insufficient evidence',
      checks: { sender: null, recipient: null, amount: null, execution: null, timeWindow: null }
    }
  }

  const time = Date.parse(timestamp)
  const checks = {
    sender: sameHex(transaction.from, claim.sender),
    recipient: sameHex(transaction.to, claim.recipient),
    amount: BigInt(transaction.value) === ethToWei(claim.amount),
    execution: receipt.status === '0x1',
    timeWindow: utcTime(claim.start) <= time && time < utcTime(claim.end)
  }
  const outcome = Object.values(checks).every(Boolean) ? 'Supports' : 'Contradicts'
  return { outcome, checks }
}

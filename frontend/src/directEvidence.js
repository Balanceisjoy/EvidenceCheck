import { utcTime } from './validation.js'

export function toBaseUnits(amount, decimals) {
  const [whole, fraction = ''] = amount.split('.')
  if (/[1-9]/.test(fraction.slice(decimals))) throw new RangeError('Amount exceeds token precision')
  return BigInt(whole + fraction.slice(0, decimals).padEnd(decimals, '0'))
}

export function sameHex(left, right) {
  return typeof left === 'string' && typeof right === 'string' &&
    left.toLowerCase() === right.toLowerCase()
}

function isAddress(value) {
  return typeof value === 'string' && /^0x[0-9a-f]{40}$/i.test(value)
}

export function isQuantity(value) {
  return typeof value === 'string' && /^0x(0|[1-9a-f][0-9a-f]{0,63})$/i.test(value)
}

export function sameNumber(left, right) {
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
export function usableEvidence(hash, tx, receipt, timestamp) {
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
  // Failed execution cannot retain logs. ETH responses may omit them.
  if (receipt.status === '0x0' && receipt.logs != null &&
      (!Array.isArray(receipt.logs) || receipt.logs.length !== 0)) return false

  if (typeof timestamp !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.000Z$/.test(timestamp)) return false
  const date = new Date(timestamp)
  return !Number.isNaN(date.getTime()) && date.toISOString() === timestamp
}

export function inTimeWindow(claim, timestamp) {
  const time = Date.parse(timestamp)
  return utcTime(claim.start) <= time && time < utcTime(claim.end)
}

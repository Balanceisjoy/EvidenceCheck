import { validateClaim } from './validation.js'
import { inTimeWindow, sameHex, toBaseUnits, usableEvidence } from './directEvidence.js'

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

  const checks = {
    sender: sameHex(transaction.from, claim.sender),
    recipient: sameHex(transaction.to, claim.recipient),
    amount: BigInt(transaction.value) === toBaseUnits(claim.amount, 18),
    execution: receipt.status === '0x1',
    timeWindow: inTimeWindow(claim, timestamp)
  }
  const outcome = Object.values(checks).every(Boolean) ? 'Supports' : 'Contradicts'
  return { outcome, checks }
}

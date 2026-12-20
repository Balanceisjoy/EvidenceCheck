import { sameHex } from './directEvidence.js'
import { compareTransactionOrder } from './transactionOrder.js'
import { validateClaim } from './validation.js'
import { verifyDirectEth } from './verifyDirectEth.js'

export function transferClaims(claim) {
  const common = { type: 'direct', asset: 'ETH', start: claim.start, end: claim.end }
  const first = {
    ...common, sender: claim.sender, recipient: claim.intermediate,
    hash: claim.hash, amount: claim.amount
  }
  const second = {
    ...common, sender: claim.intermediate, recipient: claim.recipient,
    hash: claim.secondHash, amount: claim.secondAmount
  }
  return { first, second }
}

export function verifyTwoStepEth(claim, firstEvidence, secondEvidence) {
  if (claim?.type !== 'twoStep' || claim.asset !== 'ETH' || Object.keys(validateClaim(claim)).length) {
    throw new TypeError('Expected a valid two-step ETH claim')
  }

  const legs = transferClaims(claim)
  const first = verifyDirectEth(legs.first, firstEvidence)
  const second = verifyDirectEth(legs.second, secondEvidence)

  const result = {
    outcome: 'Insufficient evidence',
    first, second,
    checks: { linkedAddress: null, transactionOrder: null },
    fundContinuity: {
      outcome: 'Insufficient evidence',
      reason: 'Transaction order does not establish that the same funds were transferred onward.'
    }
  }

  // Each direct check binds both transaction and receipt to the submitted hash.
  const mismatch = first.outcome === 'Contradicts' || second.outcome === 'Contradicts'
  if (first.outcome === 'Insufficient evidence' || second.outcome === 'Insufficient evidence') {
    // A verified mismatch can disprove the claim even when the other leg is missing.
    if (mismatch && (firstEvidence == null || secondEvidence == null)) result.outcome = 'Contradicts'
    else result.reason = 'Missing or inconsistent transfer evidence.'
    return result
  }

  const order = compareTransactionOrder(firstEvidence, secondEvidence)
  if (order === null) {
    result.reason = 'The two transaction records have inconsistent block references or timestamps.'
    return result
  }

  const linked = sameHex(firstEvidence.transaction.to, secondEvidence.transaction.from)
  result.checks = { linkedAddress: linked, transactionOrder: order }
  result.outcome = mismatch || !linked || !order ? 'Contradicts' : 'Supports'
  return result
}

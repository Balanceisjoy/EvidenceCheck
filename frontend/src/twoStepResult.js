import { directResult } from './directResult.js'
import { buildVerificationResult, submittedClaim } from './verificationResult.js'
import { transferClaims } from './verifyTwoStepEth.js'

function scopedReasons(result, scope) {
  return result.reasons.map(reason => ({ scope, ...reason }))
}

function position({ blockNumber, transactionIndex }) {
  return { blockNumber, transactionIndex }
}

export function twoStepResult(claim, firstEvidence, secondEvidence, verification) {
  const legs = transferClaims(claim)
  const first = directResult(legs.first, firstEvidence, verification.first)
  const second = directResult(legs.second, secondEvidence, verification.second)
  first.reasons = scopedReasons(first, 'first')
  second.reasons = scopedReasons(second, 'second')

  const { checks, fundContinuity } = verification
  const limitations = [fundContinuity.reason]
  if (checks.transactionOrder === null) {
    limitations.push('Individual transfer results are assessed in isolation. The sequence link and order are unverified.')
  }
  const result = buildVerificationResult(verification, {
    linkedAddress: { claimed: 'First recipient equals second sender' },
    transactionOrder: { claimed: 'First transfer before second transfer' }
  }, limitations)

  // Only expose paired observations when the verifier established the comparison.
  if (checks.linkedAddress !== null) {
    result.observations.linkedAddress.observed = {
      firstRecipient: first.observations.recipient.observed,
      secondSender: second.observations.sender.observed
    }
  }
  if (checks.transactionOrder !== null) {
    result.observations.transactionOrder.observed = {
      first: position(first.reference), second: position(second.reference)
    }
  }

  result.claim = submittedClaim(claim)
  result.first = first
  result.second = second
  result.reasons = scopedReasons(result, 'sequence')
  if (verification.reason) result.reason = verification.reason
  result.fundContinuity = { outcome: fundContinuity.outcome, reason: fundContinuity.reason }
  return result
}

// Only verified mismatches receive field-specific explanations.
const mismatches = {
  contract: ['CONTRACT_MISMATCH', 'The token contract differs from the claim.'],
  sender: ['SENDER_MISMATCH', 'The sender differs from the claim.'],
  recipient: ['RECIPIENT_MISMATCH', 'The recipient differs from the claim.'],
  amount: ['AMOUNT_MISMATCH', 'The amount differs from the claim.'],
  execution: ['EXECUTION_FAILED', 'Transaction execution failed.'],
  timeWindow: ['OUTSIDE_TIME_WINDOW', 'The transaction occurred outside the claimed UTC window.'],
  linkedAddress: ['ADDRESS_LINK_MISMATCH', 'The first recipient differs from the second sender.'],
  transactionOrder: ['ORDER_MISMATCH', 'The first transaction occurred after the second.']
}

function explain({ outcome, reason }, checks) {
  if (outcome === 'Supports') {
    return [{ code: 'ALL_CHECKS_MATCH', message: 'The required checks match the claim.' }]
  }
  if (outcome === 'Insufficient evidence') {
    return [{
      code: 'INSUFFICIENT_EVIDENCE',
      message: reason ?? 'The available evidence is insufficient to establish the claim.'
    }]
  }
  const reasons = []
  for (const [field, match] of Object.entries(checks)) {
    if (match !== false) continue
    const [code, message] = mismatches[field]
    reasons.push({ code, field, message })
  }
  // A sequence can be contradicted by a leg alone. Do not guess which one.
  if (!reasons.length) {
    reasons.push({ code: 'CLAIM_CONTRADICTED', message: reason ?? 'The evidence contradicts the claim.' })
  }
  return reasons
}

function observation(field, value) {
  if (value == null) return null
  if (field === 'amount') {
    // Both amounts use the same base unit. Never convert through Number.
    if (typeof value === 'bigint') value = value.toString()
    if (typeof value !== 'string' || !/^\d+$/.test(value)) {
      throw new TypeError('Expected an exact base-unit amount')
    }
  }
  if (typeof value === 'string' || typeof value === 'boolean' || Number.isSafeInteger(value)) return value
  throw new TypeError('Expected a scalar observation')
}

// Preserve the submitted text, excluding unrelated form or provider fields.
export function submittedClaim(claim) {
  const { type, asset, sender, recipient, hash, amount, start, end } = claim
  const fields = { type, asset, sender, recipient, hash, amount, start, end }
  if (type === 'twoStep') {
    fields.intermediate = claim.intermediate
    fields.secondHash = claim.secondHash
    fields.secondAmount = claim.secondAmount
  } else if (asset === 'ERC-20') {
    fields.contract = claim.contract
  }
  return fields
}

const referenceLimit = 'Only the submitted transaction references are assessed. EvidenceCheck does not search for other transactions.'

// Accept only selected comparisons from the caller, never raw provider responses.
export function buildVerificationResult(verification, comparisons = {}, limitations = []) {
  const { outcome, checks, reason } = verification
  if (!['Supports', 'Contradicts', 'Insufficient evidence'].includes(outcome) ||
      !checks || !Object.keys(checks).length || (reason !== undefined && typeof reason !== 'string') ||
      !Array.isArray(limitations) || !limitations.every(item => typeof item === 'string')) {
    throw new TypeError('Expected a verification result and text limitations')
  }

  const ordered = {}
  const observations = {}
  for (const field of Object.keys(checks).sort()) {
    if (!Object.hasOwn(mismatches, field) || ![true, false, null].includes(checks[field])) {
      throw new TypeError('Invalid verification check')
    }
    ordered[field] = checks[field]
    const comparison = comparisons[field]
    observations[field] = {
      claimed: observation(field, comparison?.claimed),
      observed: checks[field] === null ? null : observation(field, comparison?.observed)
    }
  }
  return {
    outcome, checks: ordered, reasons: explain(verification, ordered),
    observations, limitations: [referenceLimit, ...limitations]
  }
}

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { buildVerificationResult } from '../src/verificationResult.js'

test('preserves the verdict and checks without comparing values again', () => {
  const checks = Object.freeze({ sender: true, amount: true })
  const result = buildVerificationResult(Object.freeze({ outcome: 'Supports', checks }))
  assert.equal(result.outcome, 'Supports')
  assert.deepEqual(result.checks, checks)
  assert.deepEqual(result.reasons.map(r => r.code), ['ALL_CHECKS_MATCH'])
  assert.deepEqual(result.observations.sender, { claimed: null, observed: null })
  assert.deepEqual(result.limitations, ['Only the submitted transaction references are assessed. EvidenceCheck does not search for other transactions.'])
})

test('multiple mismatches have stable codes, fields and order regardless of key insertion', () => {
  const outcome = 'Contradicts'
  const first = buildVerificationResult({ outcome, checks: { sender: false, amount: false, execution: true } })
  const second = buildVerificationResult({ outcome, checks: { execution: true, amount: false, sender: false } })
  assert.equal(JSON.stringify(first), JSON.stringify(second))
  assert.deepEqual(first.reasons, [
    { code: 'AMOUNT_MISMATCH', field: 'amount', message: 'The amount differs from the claim.' },
    { code: 'SENDER_MISMATCH', field: 'sender', message: 'The sender differs from the claim.' }
  ])
})

test('failed execution is the only mismatch when token details are unavailable', () => {
  const result = buildVerificationResult({
    outcome: 'Contradicts', checks: { amount: null, sender: null, execution: false }
  }, { execution: { claimed: true, observed: false }, amount: { claimed: '100', observed: '0' } })
  assert.deepEqual(result.reasons.map(r => r.code), ['EXECUTION_FAILED'])
  assert.deepEqual(result.observations.execution, { claimed: true, observed: false })
  assert.deepEqual(result.observations.amount, { claimed: '100', observed: null })
})

test('preserves an exact large amount and observed zero across JSON serialization', () => {
  const amount = 2n ** 256n - 1n
  const result = buildVerificationResult({ outcome: 'Contradicts', checks: { amount: false } },
    { amount: { claimed: amount, observed: 0n } })
  assert.deepEqual(result.observations.amount, { claimed: amount.toString(), observed: '0' })
  assert.deepEqual(JSON.parse(JSON.stringify(result)), result)
})

test('retains decimal strings and excludes unrelated input properties', () => {
  const value = '9007199254740993123456789'
  const result = buildVerificationResult({ outcome: 'Supports', checks: { amount: true }, debug: 'private' },
    { amount: { claimed: value, observed: value, debug: 'private' }, sender: { observed: 'private' } })
  assert.deepEqual(result.observations, { amount: { claimed: value, observed: value } })
  assert.ok(!JSON.stringify(result).includes('private'))
})

test('unknown cause remains generic and explicit verifier explanations are preserved', () => {
  const verification = { outcome: 'Insufficient evidence', checks: { recipient: null } }
  const generic = buildVerificationResult(verification)
  assert.deepEqual(generic.reasons, [{
    code: 'INSUFFICIENT_EVIDENCE',
    message: 'The available evidence is insufficient to establish the claim.'
  }])
  const reason = 'No unique Transfer event could be identified.'
  const specific = buildVerificationResult({ ...verification, reason })
  assert.equal(specific.reasons[0].message, reason)
})

test('does not infer a failed sequence check when a leg contradicts the claim', () => {
  const result = buildVerificationResult({
    outcome: 'Contradicts', checks: { linkedAddress: true, transactionOrder: true }
  })
  assert.equal(result.outcome, 'Contradicts')
  assert.deepEqual(result.reasons.map(r => r.code), ['CLAIM_CONTRADICTED'])
})

test('continuity limits remain separate from a supported sequence', () => {
  const limits = ['Transaction order does not establish continuity of funds.']
  const result = buildVerificationResult({
    outcome: 'Supports', checks: { linkedAddress: true, transactionOrder: true }
  }, {}, limits)
  limits.length = 0
  assert.equal(result.outcome, 'Supports')
  assert.deepEqual(result.limitations.slice(1), ['Transaction order does not establish continuity of funds.'])
  assert.equal(result.reasons.length, 1)
  assert.equal(result.reasons[0].code, 'ALL_CHECKS_MATCH')
})

test('sequence checks use distinct codes without guessing the addresses or block positions', () => {
  const result = buildVerificationResult({
    outcome: 'Contradicts', checks: { linkedAddress: false, transactionOrder: false }
  })
  assert.deepEqual(result.reasons.map(r => r.code), ['ADDRESS_LINK_MISMATCH', 'ORDER_MISMATCH'])
  assert.equal(result.observations.transactionOrder.observed, null)
})

test('rejects numeric or malformed base-unit amounts instead of rounding', () => {
  const verification = { outcome: 'Supports', checks: { amount: true } }
  for (const observed of [1, 1.5, '1.2', '1e18', -1n, '0x1']) {
    assert.throws(() => buildVerificationResult(verification, { amount: { observed } }), TypeError)
  }
})

test('validation errors and technical failures are not verification results', () => {
  for (const verification of [
    { amountError: 'Excess precision' }, { outcome: 'Technical error', checks: { amount: null } },
    { outcome: 'Supports', checks: {} }, { outcome: 'Supports', checks: { sender: 'true' } }
  ]) assert.throws(() => buildVerificationResult(verification), TypeError)
})

test('rejects non-serializable or nested values in selected observations and limits', () => {
  const verification = { outcome: 'Supports', checks: { sender: true } }
  for (const observed of [NaN, Infinity, {}, () => {}, 1n]) {
    assert.throws(() => buildVerificationResult(verification, { sender: { observed } }), TypeError)
  }
  assert.throws(() => buildVerificationResult(verification, {}, [1n]), TypeError)
})

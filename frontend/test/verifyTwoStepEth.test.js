import { test } from 'node:test'
import assert from 'node:assert/strict'
import { verifyTwoStepEth } from '../src/verifyTwoStepEth.js'
import { lookupTwoStep } from '../src/lookupTwoStep.js'
import { twoStepResult } from '../src/twoStepResult.js'

// Appendix B TX1 and TX3. Block hashes and transaction indices are synthetic.
const claim = {
  type: 'twoStep', asset: 'ETH',
  sender: '0x4e5bc1CD2C421ECfef65395b3237F90A97178c55',
  intermediate: '0xd97107064B8c7520aaE6c6e6CA75bb2aa73B670D',
  recipient: '0x4e58c1183b91df3708FB5861ff3531dc128E6e11',
  hash: '0xb34bbd6f3b174394e2e3aee3e441270da85482a38c82ba6ed4f69364fa649c11',
  secondHash: '0x3a09aada75133fccf8e5f2ec6419cab98d0aba9edbee6ea0f90e2b179ebe7703',
  amount: '0.1', secondAmount: '260',
  start: '2026-06-10T00:00', end: '2026-07-02T00:00'
}

function record(hash, from, to, wei, height, timestamp, digit) {
  const position = {
    blockNumber: '0x' + height.toString(16), blockHash: '0x' + digit.repeat(64), transactionIndex: '0x2'
  }
  return {
    transaction: { ...position, hash, from, to, value: '0x' + wei.toString(16), chainId: '0x1' },
    receipt: { ...position, transactionHash: hash, status: '0x1' },
    timestamp
  }
}

const tx1 = record(claim.hash, claim.sender, claim.intermediate, 100000000000000000n,
  25286315, '2026-06-10T10:01:23.000Z', 'a')
const tx3 = record(claim.secondHash, claim.intermediate.toLowerCase(), claim.recipient,
  260000000000000000000n, 25435264, '2026-07-01T04:25:59.000Z', 'b')
const matches = { sender: true, recipient: true, amount: true, execution: true, timeWindow: true }
const unknown = { linkedAddress: null, transactionOrder: null }

function failed(data) {
  return { ...data, receipt: { ...data.receipt, status: '0x0' } }
}

function sameBlock(index) {
  const { blockNumber, blockHash } = tx1.transaction
  const position = { blockNumber, blockHash, transactionIndex: index }
  return {
    transaction: { ...tx3.transaction, ...position },
    receipt: { ...tx3.receipt, ...position },
    timestamp: tx1.timestamp
  }
}

test('T06 supports the linked TX1 and TX3 sequence with independent amounts', () => {
  const result = verifyTwoStepEth(claim, tx1, tx3)
  assert.equal(result.outcome, 'Supports')
  assert.deepEqual(result.first.checks, matches)
  assert.deepEqual(result.second.checks, matches)
  assert.deepEqual(result.checks, { linkedAddress: true, transactionOrder: true })
})

// The form has only one B. Use the actual first recipient for the reversed claim.
const reversed = {
  ...claim, sender: claim.intermediate, intermediate: claim.recipient, recipient: claim.intermediate,
  hash: claim.secondHash, secondHash: claim.hash, amount: '260', secondAmount: '0.1'
}

test('T07 reverses references and amounts, breaking order and the actual address link', () => {
  const result = verifyTwoStepEth(reversed, tx3, tx1)
  assert.equal(result.outcome, 'Contradicts')
  assert.deepEqual(result.first.checks, matches)
  assert.deepEqual(result.second.checks, { ...matches, sender: false })
  assert.deepEqual(result.checks, { linkedAddress: false, transactionOrder: false })
})

test('T08 a supported sequence cannot establish fund continuity', () => {
  const result = verifyTwoStepEth(claim, tx1, tx3)
  assert.equal(result.outcome, 'Supports')
  assert.equal(result.fundContinuity.outcome, 'Insufficient evidence')
  assert.match(result.fundContinuity.reason, /does not establish.*same funds/)
})

for (const [index, outcome] of [['0x1', 'Contradicts'], ['0x3', 'Supports']]) {
  test('only order changes in the same block at index ' + index, () => {
    const result = verifyTwoStepEth(claim, tx1, sameBlock(index))
    assert.equal(result.first.outcome, 'Supports')
    assert.equal(result.second.outcome, 'Supports')
    assert.equal(result.checks.linkedAddress, true)
    assert.equal(result.checks.transactionOrder, index === '0x3')
    assert.equal(result.outcome, outcome)
  })
}

for (const [leg, field, changes] of [
  ['first', 'sender', { sender: claim.recipient }],
  ['second', 'recipient', { recipient: claim.sender }],
  ['first', 'amount', { amount: '0.100000000000000001' }],
  ['second', 'amount', { secondAmount: '259.999999999999999999' }],
  ['first', 'timeWindow', { start: '2026-06-10T10:01:24' }],
  ['second', 'timeWindow', { end: '2026-07-01T04:25:59' }]
]) {
  test(leg + ' mismatch only: ' + field, () => {
    const result = verifyTwoStepEth({ ...claim, ...changes }, tx1, tx3)
    assert.equal(result.outcome, 'Contradicts')
    assert.deepEqual(result[leg].checks, { ...matches, [field]: false })
    assert.deepEqual(result[leg === 'first' ? 'second' : 'first'].checks, matches)
  })
}

test('both legs use the claimed B even when the observed addresses are linked', () => {
  const result = verifyTwoStepEth({ ...claim, intermediate: claim.sender }, tx1, tx3)
  assert.equal(result.outcome, 'Contradicts')
  assert.equal(result.first.checks.recipient, false)
  assert.equal(result.second.checks.sender, false)
  assert.equal(result.checks.linkedAddress, true)
})

test('a different second sender breaks the observed link', () => {
  const other = { ...tx3, transaction: { ...tx3.transaction, from: claim.sender } }
  const result = verifyTwoStepEth(claim, tx1, other)
  assert.equal(result.outcome, 'Contradicts')
  assert.deepEqual(result.checks, { linkedAddress: false, transactionOrder: true })
})

test('inclusive UTC start and equal outer addresses are allowed', () => {
  const other = { ...tx3, transaction: { ...tx3.transaction, to: claim.sender } }
  const input = { ...claim, recipient: claim.sender, start: '2026-06-10T10:01:23' }
  assert.equal(verifyTwoStepEth(input, tx1, other).outcome, 'Supports')
})

for (const [name, a, b] of [
  ['first', failed(tx1), tx3], ['second', tx1, failed(tx3)],
  ['first with second absent', failed(tx1), null], ['second with first absent', null, failed(tx3)]
]) {
  test('confirmed failure: ' + name, () => {
    const result = verifyTwoStepEth(claim, a, b)
    assert.equal(result.outcome, 'Contradicts')
    if (!a || !b) assert.deepEqual(result.checks, unknown)
    assert.equal(result.fundContinuity.outcome, 'Insufficient evidence')
  })
}

for (const [name, a, b] of [
  ['first absent', null, tx3],
  ['second absent', tx1, undefined],
  ['both absent', null, null],
  ['missing receipt', { ...tx1, receipt: null }, tx3],
  ['wrong first reference', failed(tx3), tx3],
  ['wrong second reference', tx1, failed(tx1)],
  ['swapped evidence without swapping claim', tx3, tx1],
  ['wrong receipt hash', tx1, { ...tx3, receipt: { ...tx3.receipt, transactionHash: claim.hash } }],
  ['failed leg with inconsistent receipt', tx1, { ...failed(tx3), timestamp: 'invalid' }],
  ['conflicting second record alongside failure', failed(tx1), tx1],
  ['identical position alongside failure', failed(tx1), sameBlock('0x02')],
  ['conflicting timestamps alongside failure', tx1, { ...failed(tx3), timestamp: tx1.timestamp }]
]) {
  test('cannot establish sequence: ' + name, () => {
    const result = verifyTwoStepEth(claim, a, b)
    assert.equal(result.outcome, 'Insufficient evidence')
    assert.deepEqual(result.checks, unknown)
    assert.ok(result.reason)
  })
}

test('invalid input is rejected before evidence comparison', () => {
  for (const change of [
    { type: 'direct' }, { asset: 'ERC-20' }, { hash: '0x12' }, { secondHash: '0x12' },
    { secondHash: '0x' + claim.hash.slice(2).toUpperCase() }, { intermediate: '' },
    { amount: '0' }, { secondAmount: '0' }, { end: claim.start }
  ]) {
    assert.throws(() => verifyTwoStepEth({ ...claim, ...change }, tx1, tx3), TypeError)
  }
})

// Exercise the HTTP path with the same fixtures, advancing only the inter-request timer.
async function advanceLookup(t) {
  await new Promise(resolve => setImmediate(resolve))
  t.mock.timers.tick(1100)
}

test('lookup waits for the first body and the pause before requesting the second hash', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const signal = new AbortController().signal
  const body = Promise.withResolvers()
  const requests = []
  t.mock.method(globalThis, 'fetch', async (path, options) => {
    assert.equal(options.signal, signal)
    requests.push(path)
    return requests.length === 1 ? { ok: true, json: () => body.promise } : Response.json(tx3)
  })
  const pending = lookupTwoStep(claim, signal)
  await advanceLookup(t)
  assert.equal(requests.length, 1)
  body.resolve(tx1)
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(requests.length, 1)
  t.mock.timers.tick(1100)
  const result = await pending
  const decision = verifyTwoStepEth(claim, tx1, tx3)
  assert.deepEqual(result, twoStepResult(claim, tx1, tx3, decision))
  assert.equal(result.outcome, decision.outcome)
  assert.deepEqual(result.checks, decision.checks)
  assert.deepEqual(requests, ['/api/transactions/' + claim.hash, '/api/transactions/' + claim.secondHash])
})

function describeSequence(input, a, b) {
  return twoStepResult(input, a, b, verifyTwoStepEth(input, a, b))
}

test('T06 preserves only submitted claim fields, both direct comparisons and positions', () => {
  const input = { ...claim, debug: 'private', contract: 'unused' }
  const result = describeSequence(input, tx1, tx3)
  assert.deepEqual(result.claim, claim)
  assert.equal(result.first.claim.recipient, claim.intermediate)
  assert.equal(result.second.claim.sender, claim.intermediate)
  assert.equal(result.first.reference.transactionHash, claim.hash)
  assert.equal(result.second.reference.transactionHash, claim.secondHash)
  assert.equal(result.first.observations.amount.observed, '100000000000000000')
  assert.equal(result.second.observations.amount.observed, '260000000000000000000')
  assert.deepEqual(result.observations.linkedAddress.observed, {
    firstRecipient: tx1.transaction.to, secondSender: tx3.transaction.from
  })
  assert.deepEqual(result.observations.transactionOrder.observed, {
    first: { blockNumber: '0x181d6ab', transactionIndex: '0x2' },
    second: { blockNumber: '0x1841c80', transactionIndex: '0x2' }
  })
  const json = JSON.stringify(result)
  assert.deepEqual(JSON.parse(json), result)
  assert.equal(json, JSON.stringify(describeSequence(claim, tx1, tx3)))
})

test('T07 separates the second sender mismatch from the link and order mismatches', () => {
  const result = describeSequence(reversed, tx3, tx1)
  assert.equal(result.outcome, 'Contradicts')
  assert.deepEqual(result.reasons.map(r => [r.scope, r.code]), [
    ['sequence', 'ADDRESS_LINK_MISMATCH'], ['sequence', 'ORDER_MISMATCH']
  ])
  assert.equal(result.first.reasons[0].scope, 'first')
  assert.equal(result.second.reasons[0].scope, 'second')
  assert.equal(result.second.reasons[0].code, 'SENDER_MISMATCH')
  assert.equal(result.observations.linkedAddress.observed.secondSender, tx1.transaction.from)
  assert.equal(result.observations.transactionOrder.observed.first.blockNumber, tx3.transaction.blockNumber)
})

test('T08 continuity stays separate even when every sequence check matches', () => {
  const result = describeSequence(claim, tx1, tx3)
  assert.equal(result.outcome, 'Supports')
  assert.equal(result.fundContinuity.outcome, 'Insufficient evidence')
  assert.ok(result.limitations.includes(result.fundContinuity.reason))
  assert.deepEqual(result.reasons.map(r => r.code), ['ALL_CHECKS_MATCH'])
})

test('a wrong claimed B does not make the observed address link a mismatch', () => {
  const result = describeSequence({ ...claim, intermediate: claim.sender }, tx1, tx3)
  assert.equal(result.outcome, 'Contradicts')
  assert.equal(result.observations.linkedAddress.claimed, 'First recipient equals second sender')
  assert.deepEqual(result.observations.linkedAddress.observed, {
    firstRecipient: tx1.transaction.to, secondSender: tx3.transaction.from
  })
  assert.equal(result.first.observations.recipient.claimed, claim.sender)
  assert.equal(result.second.observations.sender.claimed, claim.sender)
  assert.equal(result.checks.linkedAddress, true)
  assert.equal(result.first.reasons[0].code, 'RECIPIENT_MISMATCH')
  assert.equal(result.second.reasons[0].code, 'SENDER_MISMATCH')
})

test('same-block order retains the distinct transaction indices', () => {
  const result = describeSequence(claim, tx1, sameBlock('0x1'))
  assert.equal(result.checks.transactionOrder, false)
  const { first, second } = result.observations.transactionOrder.observed
  assert.equal(first.blockNumber, second.blockNumber)
  assert.equal(first.transactionIndex, '0x2')
  assert.equal(second.transactionIndex, '0x1')
})

for (const [name, other, expected] of [
  ['absent second record', null, 'Contradicts'],
  ['wrong second reference', tx1, 'Insufficient evidence'],
  ['duplicate position', sameBlock('0x2'), 'Insufficient evidence'],
  ['inconsistent time', { ...tx3, timestamp: tx1.timestamp }, 'Insufficient evidence']
]) {
  test(name + ' cannot establish paired observations alongside a failed first transfer', () => {
    const result = describeSequence(claim, failed(tx1), other)
    assert.equal(result.outcome, expected)
    assert.equal(result.first.reasons[0].code, 'EXECUTION_FAILED')
    assert.deepEqual(result.checks, unknown)
    assert.equal(result.observations.linkedAddress.observed, null)
    assert.equal(result.observations.transactionOrder.observed, null)
    assert.equal(result.fundContinuity.outcome, 'Insufficient evidence')
    assert.ok(result.limitations.some(text => text.includes('in isolation')))
    if (expected === 'Insufficient evidence') {
      assert.equal(result.reasons[0].code, 'INSUFFICIENT_EVIDENCE')
      assert.equal(result.reasons[0].message, result.reason)
    }
  })
}

for (const missing of [1, 2]) {
  test('HTTP 404 on leg ' + missing + ' preserves the other leg', async t => {
    t.mock.timers.enable({ apis: ['setTimeout'] })
    let count = 0
    t.mock.method(globalThis, 'fetch', async () => {
      if (++count === missing) return new Response(null, { status: 404 })
      return Response.json(count === 1 ? tx1 : tx3)
    })
    const pending = lookupTwoStep(claim, new AbortController().signal)
    await advanceLookup(t)
    const result = await pending
    assert.equal(result.outcome, 'Insufficient evidence')
    assert.equal(result[missing === 1 ? 'second' : 'first'].outcome, 'Supports')
    assert.equal(count, 2)
  })
}

for (const failure of [1, 2]) {
  test('HTTP 502 on leg ' + failure + ' rejects without a verdict', async t => {
    t.mock.timers.enable({ apis: ['setTimeout'] })
    let count = 0
    t.mock.method(globalThis, 'fetch', async () =>
      ++count === failure ? new Response(null, { status: 502 }) : Response.json(tx1))
    const rejected = assert.rejects(lookupTwoStep(claim, new AbortController().signal), /Lookup failed/)
    await advanceLookup(t)
    await rejected
    assert.equal(count, failure)
  })
}

test('invalid input and pre-cancelled lookups send no requests', async t => {
  const request = t.mock.method(globalThis, 'fetch', async () => Response.json(tx1))
  await assert.rejects(lookupTwoStep({ ...claim, secondHash: claim.hash }, new AbortController().signal), TypeError)
  await assert.rejects(lookupTwoStep(claim, AbortSignal.abort()), { name: 'AbortError' })
  assert.equal(request.mock.callCount(), 0)
})

test('cancellation during the pause prevents a second request', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const request = t.mock.method(globalThis, 'fetch', async () => Response.json(tx1))
  const controller = new AbortController()
  const pending = lookupTwoStep(claim, controller.signal)
  await new Promise(resolve => setImmediate(resolve))
  controller.abort()
  await assert.rejects(pending, { name: 'AbortError' })
  t.mock.timers.tick(1100)
  assert.equal(request.mock.callCount(), 1)
})

for (const leg of [1, 2]) {
  test('late response on leg ' + leg + ' cannot produce a stale result', async t => {
    t.mock.timers.enable({ apis: ['setTimeout'] })
    const controller = new AbortController()
    let count = 0
    t.mock.method(globalThis, 'fetch', async () => {
      if (++count === leg) controller.abort()
      return Response.json(count === 1 ? tx1 : tx3)
    })
    const pending = assert.rejects(lookupTwoStep(claim, controller.signal), { name: 'AbortError' })
    await advanceLookup(t)
    await pending
    assert.equal(count, leg)
  })
}

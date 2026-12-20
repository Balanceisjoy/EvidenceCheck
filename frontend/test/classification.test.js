import assert from 'node:assert/strict'
import { test } from 'node:test'
import { verifyDirectEth } from '../src/verifyDirectEth.js'
import { verifyDirectErc20 } from '../src/verifyDirectErc20.js'
import { verifyTwoStepEth } from '../src/verifyTwoStepEth.js'
import { lookupDirect } from '../src/lookupDirect.js'
import { lookupTwoStep } from '../src/lookupTwoStep.js'
import { contract, log } from './tx2Fixture.js'

// Synthetic Mainnet records. Only the ERC-20 event uses the Appendix B fixture.
const a = '0x' + log.topics[1].slice(-40)
const b = '0x' + log.topics[2].slice(-40)
const c = '0x' + 'c'.repeat(40)
const eth = {
  type: 'direct', asset: 'ETH', sender: a, recipient: b, amount: '1',
  hash: '0x' + '1'.repeat(64), start: '2026-07-13T00:00', end: '2026-07-14T00:00'
}
const token = { ...eth, asset: 'ERC-20', contract, amount: '100', hash: log.transactionHash }
const sequence = {
  ...eth, type: 'twoStep', intermediate: b, recipient: c,
  secondHash: '0x' + '2'.repeat(64), secondAmount: '2'
}

function record(hash, from, to, value, blockNumber, blockHash, timestamp) {
  const position = { blockNumber, blockHash, transactionIndex: '0x0' }
  return {
    transaction: { ...position, hash, from, to, value, chainId: '0x1' },
    receipt: { ...position, transactionHash: hash, status: '0x1' },
    timestamp
  }
}

const first = record(eth.hash, a, b, '0xde0b6b3a7640000', '0x10', '0x' + 'a'.repeat(64), '2026-07-13T00:00:00.000Z')
const second = record(sequence.secondHash, b, c, '0x1bc16d674ec80000', '0x11', '0x' + 'b'.repeat(64), '2026-07-13T00:00:12.000Z')
const transfer = record(token.hash, a, contract, '0x0', log.blockNumber, log.blockHash, '2026-07-13T11:40:47.000Z')
transfer.receipt.logs = [log]
transfer.token = {
  contract, blockHash: log.blockHash, verified: true, source: 'Offline fixture',
  decimals: 6, parentDecimals: 6, blockDecimals: 6
}

function receiptWith(data, changes) {
  return { ...data, receipt: { ...data.receipt, ...changes } }
}

const cases = [
  ['direct ETH', eth, first, verifyDirectEth, lookupDirect],
  ['direct ERC-20', token, transfer, verifyDirectErc20, lookupDirect],
  ['two-step ETH', sequence, first, (claim, data) => verifyTwoStepEth(claim, data, second), lookupTwoStep]
]

for (const [name, claim, evidence, verify, lookup] of cases) {
  const wrongAmount = { ...claim, amount: '3' }

  test(name + ': complete matching evidence supports the claim', () => {
    assert.equal(verify(claim, evidence).outcome, 'Supports')
  })

  test(name + ': reliable amount and sender mismatches both remain visible', () => {
    const result = verify({ ...wrongAmount, sender: c }, evidence)
    assert.equal(result.outcome, 'Contradicts')
    const checks = (result.first ?? result).checks
    assert.equal(checks.sender, false)
    assert.equal(checks.amount, false)
  })

  test(name + ': confirmed failed execution contradicts success', () => {
    const failed = receiptWith(evidence, { status: '0x0', logs: [] })
    const result = verify(claim, { ...failed, token: undefined })
    assert.equal(result.outcome, 'Contradicts')
    assert.equal((result.first ?? result).checks.execution, false)
  })

  for (const [issue, data] of [
    ['absent record', null],
    ['missing receipt', { ...evidence, receipt: null }],
    ['missing timestamp', { ...evidence, timestamp: undefined }],
    ['unlinked failed receipt', receiptWith(evidence, { status: '0x0', transactionHash: '0x' + 'f'.repeat(64) })],
    ['inconsistent block', receiptWith(evidence, { blockNumber: '0xff' })]
  ]) {
    test(name + ': ' + issue + ' cannot establish an amount mismatch', () => {
      const result = verify(wrongAmount, data)
      assert.equal(result.outcome, 'Insufficient evidence')
      assert.ok(Object.values((result.first ?? result).checks).every(value => value === null))
    })
  }

  test(name + ': invalid claims and technical failures produce no verdict', async t => {
    assert.throws(() => verify({ ...claim, hash: '0x1' }, evidence), TypeError)
    t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 502 }))
    await assert.rejects(lookup(claim, new AbortController().signal), /Lookup failed/)
  })
}

test('B04: confirmed contract creation conflicts with a direct recipient', () => {
  const creation = receiptWith(first, { to: null, contractAddress: c })
  creation.transaction = { ...first.transaction, to: null }
  assert.equal(verifyDirectEth(eth, creation).outcome, 'Contradicts')
  assert.equal(verifyDirectEth(eth, receiptWith(creation, { contractAddress: null })).outcome, 'Insufficient evidence')
})

test('B05: missing events, ambiguous events and unverified precision cannot support a claim', () => {
  const ambiguous = [log, { ...log, logIndex: '0x13' }]
  for (const data of [
    receiptWith(transfer, { logs: [] }),
    receiptWith(transfer, { logs: ambiguous }),
    { ...transfer, token: { ...transfer.token, verified: false } }
  ]) {
    assert.equal(verifyDirectErc20(token, data).outcome, 'Insufficient evidence')
  }
})

test('B05: excess precision is a field error without a verdict', async t => {
  t.mock.method(globalThis, 'fetch', async () => Response.json(transfer))
  const result = await lookupDirect({ ...token, amount: '100.0000001' }, new AbortController().signal)
  assert.ok(result.amountError)
  assert.equal(result.outcome, undefined)
})

test('B06: an absent second leg differs from a conflicting record alongside a failure', () => {
  const failed = receiptWith(first, { status: '0x0' })
  assert.equal(verifyTwoStepEth(sequence, failed, null).outcome, 'Contradicts')
  assert.equal(verifyTwoStepEth(sequence, failed, first).outcome, 'Insufficient evidence')
})

test('B06: fund continuity remains unproven for every sequence outcome', () => {
  for (const [data, expected] of [[second, 'Supports'], [receiptWith(second, { status: '0x0' }), 'Contradicts'],
    [null, 'Insufficient evidence']]) {
    const result = verifyTwoStepEth(sequence, first, data)
    assert.equal(result.outcome, expected)
    assert.equal(result.fundContinuity.outcome, 'Insufficient evidence')
  }
})

for (const [name, claim, evidence, verify] of cases) {
  test(name + ': failed execution with retained or malformed logs is unreliable', () => {
    for (const logs of [[{ ...log, ...evidence.receipt }], {}]) {
      const failed = receiptWith(evidence, { status: '0x0', logs })
      assert.equal(verify(claim, failed).outcome, 'Insufficient evidence')
    }
  })

  test(name + ': confirmed failure does not require logs or precision', () => {
    const failed = receiptWith(evidence, { status: '0x0' })
    delete failed.receipt.logs
    delete failed.token
    assert.equal(verify(claim, failed).outcome, 'Contradicts')
  })
}

test('conflicting precision cannot establish a match or a mismatch', () => {
  const data = { ...transfer, token: { ...transfer.token, parentDecimals: 8, blockDecimals: 6 } }
  assert.equal(verifyDirectErc20(token, data).outcome, 'Insufficient evidence')
  assert.equal(verifyDirectErc20({ ...token, amount: '3' }, data).outcome, 'Insufficient evidence')
})

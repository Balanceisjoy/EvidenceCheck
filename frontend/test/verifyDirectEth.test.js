import { test } from 'node:test'
import assert from 'node:assert/strict'
import { verifyDirectEth } from '../src/verifyDirectEth.js'
import { lookupDirect } from '../src/lookupDirect.js'

// Appendix B TX1 and the block identifiers recorded during B02.
const claim = {
  type: 'direct', asset: 'ETH',
  hash: '0xb34bbd6f3b174394e2e3aee3e441270da85482a38c82ba6ed4f69364fa649c11',
  sender: '0x4e5bc1CD2C421ECfef65395b3237F90A97178c55',
  recipient: '0xd97107064B8c7520aaE6c6e6CA75bb2aa73B670D',
  amount: '0.1', start: '2026-06-10T00:00', end: '2026-06-11T00:00'
}
const position = {
  blockNumber: '0x181d6ab', transactionIndex: '0x61',
  blockHash: '0xda3670ce10995fee3ab9fd30a43bf023b0279ab0eb55a6b0d20cb606eee733c5'
}
const transaction = {
  ...position, chainId: '0x1', hash: claim.hash, value: '0x16345785d8a0000',
  from: claim.sender.toLowerCase(), to: claim.recipient.toLowerCase()
}
const receipt = { ...position, transactionHash: claim.hash, status: '0x1' }
const evidence = { transaction, receipt, timestamp: '2026-06-10T10:01:23.000Z' }
const matches = { sender: true, recipient: true, amount: true, execution: true, timeWindow: true }

function lookup(t, input, data) {
  t.mock.method(globalThis, 'fetch', async () => Response.json(data))
  return lookupDirect(input, new AbortController().signal)
}

test('T01 direct result retains linked public references and exact wei', async t => {
  const result = await lookup(t, claim, {
    ...evidence, transaction: { ...transaction, debug: 'private' }, receipt: { ...receipt, logs: ['private'] }
  })
  assert.equal(result.outcome, 'Supports')
  assert.deepEqual(result.checks, matches)
  assert.equal(result.reasons[0].code, 'ALL_CHECKS_MATCH')
  assert.deepEqual(result.reference, {
    ...position, transactionHash: claim.hash, chainId: '0x1', source: 'Etherscan API V2',
    timestamp: evidence.timestamp, receiptStatus: '0x1'
  })
  assert.equal(result.claim.hash, claim.hash)
  assert.deepEqual(result.claim, claim)
  assert.deepEqual(result.observations.sender, { claimed: claim.sender, observed: transaction.from })
  assert.deepEqual(result.observations.amount, { claimed: '100000000000000000', observed: '100000000000000000' })
  assert.equal(result.decimals, 18)
  assert.match(result.limitations.join(' '), /Internal transfers/)
  assert.ok(!JSON.stringify(result).includes('private'))
  assert.deepEqual(JSON.parse(JSON.stringify(result)), result)
})

for (const [name, change, field, code, claimed, observed] of [
  ['T03', { amount: '5' }, 'amount', 'AMOUNT_MISMATCH', '5000000000000000000', '100000000000000000'],
  ['T04', { recipient: claim.sender }, 'recipient', 'RECIPIENT_MISMATCH', claim.sender, transaction.to],
  ['T05', { start: claim.end, end: '2026-06-12T00:00' }, 'timeWindow', 'OUTSIDE_TIME_WINDOW',
    '[2026-06-11T00:00:00.000Z, 2026-06-12T00:00:00.000Z)', evidence.timestamp]
]) {
  test(name + ' retains both sides of the mismatch', async t => {
    const result = await lookup(t, { ...claim, ...change }, evidence)
    assert.equal(result.outcome, 'Contradicts')
    assert.deepEqual(result.observations[field], { claimed, observed })
    assert.deepEqual(result.reasons.map(reason => reason.code), [code])
  })
}

test('T09 an unlinked receipt cannot supply observations or block references', async t => {
  const result = await lookup(t, claim, { ...evidence, receipt: { ...receipt, blockHash: claim.hash } })
  assert.equal(result.outcome, 'Insufficient evidence')
  assert.equal(result.reference, null)
  assert.equal(result.claim.hash, claim.hash)
  assert.equal(result.observations.amount.claimed, '100000000000000000')
  assert.ok(Object.values(result.observations).every(item => item.observed === null))
})

test('failed ETH execution keeps all mismatches and identifies attempted value', async t => {
  const result = await lookup(t, { ...claim, recipient: claim.sender, amount: '5' },
    { ...evidence, receipt: { ...receipt, status: '0x0' } })
  assert.deepEqual(result.reasons.map(reason => reason.code),
    ['AMOUNT_MISMATCH', 'EXECUTION_FAILED', 'RECIPIENT_MISMATCH'])
  assert.equal(result.observations.execution.observed, false)
  assert.match(result.limitations.join(' '), /attempted amount/)
})

test('T01 supports TX1 with mixed-case addresses', () => {
  assert.deepEqual(verifyDirectEth(claim, evidence), { outcome: 'Supports', checks: matches })
})

for (const [name, change, field] of [
  ['T03 wrong amount', { amount: '5' }, 'amount'],
  ['T04 wrong recipient', { recipient: claim.sender }, 'recipient'],
  ['T05 wrong day', { start: claim.end, end: '2026-06-12T00:00' }, 'timeWindow'],
  ['wrong sender', { sender: claim.recipient }, 'sender'],
  ['one wei above TX1', { amount: '0.100000000000000001' }, 'amount'],
  ['exclusive UTC end', { end: '2026-06-10T10:01:23' }, 'timeWindow']
]) {
  test(name, () => {
    assert.deepEqual(verifyDirectEth({ ...claim, ...change }, evidence), {
      outcome: 'Contradicts', checks: { ...matches, [field]: false }
    })
  })
}

test('inclusive UTC start and trailing zeros', () => {
  const input = { ...claim, start: '2026-06-10T10:01:23', amount: '0.100000000000000000' }
  assert.equal(verifyDirectEth(input, evidence).outcome, 'Supports')
})

test('failed execution contradicts successful transfer', () => {
  const failed = { ...evidence, receipt: { ...receipt, status: '0x0' } }
  assert.deepEqual(verifyDirectEth(claim, failed), {
    outcome: 'Contradicts', checks: { ...matches, execution: false }
  })
})

const otherHash = '0x' + 'a'.repeat(64)
function withTx(fields) {
  return { ...evidence, transaction: { ...transaction, ...fields } }
}
function withReceipt(fields) {
  return { ...evidence, receipt: { ...receipt, ...fields } }
}

for (const [name, data] of [
  ['unavailable data', null],
  ['missing transaction', { ...evidence, transaction: undefined }],
  ['missing receipt', { ...evidence, receipt: null }],
  ['pending', withTx({ blockNumber: null })],
  ['another transaction', withTx({ hash: otherHash })],
  ['another receipt', withReceipt({ transactionHash: otherHash })],
  ['wrong chain', withTx({ chainId: '0x2' })],
  ['conflicting receipt chain', withReceipt({ chainId: '0x2' })],
  ['block number mismatch', withReceipt({ blockNumber: '0x1' })],
  ['block hash mismatch', withReceipt({ blockHash: otherHash })],
  ['index mismatch', withReceipt({ transactionIndex: '0x0' })],
  ['inconsistent sender', withReceipt({ from: claim.recipient })],
  ['inconsistent recipient', withReceipt({ to: claim.sender })],
  ['contract creation receipt with a direct recipient', withReceipt({ contractAddress: claim.sender })],
  ['unconfirmed null recipient', withTx({ to: null })],
  ['missing recipient', withTx({ to: undefined })],
  ['invalid recipient', withTx({ to: '0x1234' })],
  ['decimal chain ID', withTx({ chainId: '1' })],
  ['numeric receipt chain ID', withReceipt({ chainId: 1 })],
  ['empty hex index', withReceipt({ transactionIndex: '0x' })],
  ['invalid block number', withTx({ blockNumber: '0xzz' })],
  ['oversized index', withTx({ transactionIndex: '0x' + '0'.repeat(63) + '61' })],
  ['noncanonical wei', withTx({ value: '0x01' })],
  ['invalid address', withTx({ from: '0x1' })],
  ['invalid value', withTx({ value: '0xz' })],
  ['numeric value', withTx({ value: 1 })],
  ['invalid status', withReceipt({ status: '0x2' })],
  ['missing time', { ...evidence, timestamp: undefined }],
  ['impossible date', { ...evidence, timestamp: '2026-02-30T00:00:00.000Z' }]
]) {
  test('T09 insufficient evidence even with a different amount: ' + name, () => {
    const result = verifyDirectEth({ ...claim, amount: '5' }, data)
    assert.equal(result.outcome, 'Insufficient evidence')
    assert.deepEqual(Object.values(result.checks), [null, null, null, null, null])
  })
}

test('a consistent pair for a different hash cannot support or contradict this claim', () => {
  assert.equal(verifyDirectEth({ ...claim, hash: otherHash }, evidence).outcome, 'Insufficient evidence')
})

const creation = {
  ...evidence,
  transaction: { ...transaction, to: null },
  receipt: { ...receipt, to: null, contractAddress: '0x' + 'c'.repeat(40) }
}

test('confirmed contract creation contradicts a direct recipient', () => {
  assert.deepEqual(verifyDirectEth(claim, creation), {
    outcome: 'Contradicts', checks: { ...matches, recipient: false }
  })
})

test('missing or malformed transaction destination is not explicit null', () => {
  for (const to of [undefined, '', '0x123']) {
    const data = { ...creation, transaction: { ...transaction, to } }
    assert.equal(verifyDirectEth(claim, data).outcome, 'Insufficient evidence')
  }
})

test('ambiguous or inconsistent creation receipt cannot establish a contradiction', () => {
  for (const change of [
    { to: undefined }, { to: claim.recipient }, { status: '0x0' },
    { contractAddress: null }, { contractAddress: undefined }, { contractAddress: '0x123' },
    { transactionHash: otherHash }
  ]) {
    const data = { ...creation, receipt: { ...creation.receipt, ...change } }
    assert.equal(verifyDirectEth(claim, data).outcome, 'Insufficient evidence')
  }
})

test('compares valid hexadecimal identifiers numerically like B02', () => {
  const data = {
    ...evidence,
    transaction: { ...transaction, chainId: '0x01', transactionIndex: '0x061' },
    receipt: { ...receipt, chainId: '0x1', blockNumber: '0x0181D6AB' }
  }
  assert.equal(verifyDirectEth(claim, data).outcome, 'Supports')
})

test('large adjacent block numbers remain distinct', () => {
  const data = {
    ...evidence,
    transaction: { ...transaction, blockNumber: '0x20000000000000' },
    receipt: { ...receipt, blockNumber: '0x20000000000001' }
  }
  assert.equal(verifyDirectEth(claim, data).outcome, 'Insufficient evidence')
})

test('UTC minute and second boundaries agree during a daylight saving transition', () => {
  const input = { ...claim, start: '2026-03-29T02:30', end: '2026-03-29T02:30:01' }
  const start = { ...evidence, timestamp: '2026-03-29T02:30:00.000Z' }
  const end = { ...evidence, timestamp: '2026-03-29T02:30:01.000Z' }
  assert.equal(verifyDirectEth(input, start).outcome, 'Supports')
  assert.equal(verifyDirectEth(input, end).checks.timeWindow, false)
})

test('rejects invalid input and unsupported claim types before comparison', () => {
  for (const change of [{ hash: 'bad' }, { end: claim.start }, { asset: 'ERC-20' }, { type: 'twoStep' }]) {
    assert.throws(() => verifyDirectEth({ ...claim, ...change }, evidence), TypeError)
  }
})

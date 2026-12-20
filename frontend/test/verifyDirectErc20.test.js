import { test } from 'node:test'
import assert from 'node:assert/strict'
import { verifyDirectErc20 } from '../src/verifyDirectErc20.js'
import { lookupDirect } from '../src/lookupDirect.js'
import { contract, log, topics } from './tx2Fixture.js'

const claim = {
  type: 'direct', asset: 'ERC-20', contract, hash: log.transactionHash,
  sender: '0x68d56baEC4934775797599d435b5C2548D10C711',
  recipient: '0xFa7C7Aac05b98bbbF552e0086e63378Fe603ED0D',
  amount: '100', start: '2026-07-13T00:00', end: '2026-07-14T00:00'
}
const position = {
  blockHash: log.blockHash, blockNumber: log.blockNumber, transactionIndex: log.transactionIndex
}
// Synthetic outer sender to ensure only the event determines token parties.
const transaction = {
  ...position, chainId: '0x1', hash: claim.hash, from: '0x' + '1'.repeat(40), to: contract, value: '0x0'
}
const receipt = { ...position, transactionHash: claim.hash, status: '0x1', logs: [log] }
const token = {
  contract, blockHash: log.blockHash, source: 'Appendix B TX2', verified: true,
  decimals: 6, parentDecimals: 6, blockDecimals: 6
}
const evidence = { transaction, receipt, timestamp: '2026-07-13T11:40:47.000Z', token }
const matches = { contract: true, sender: true, recipient: true, amount: true, execution: true, timeWindow: true }
const second = { ...log, logIndex: '0x1a' }
const other = { ...second, topics: [topics[0], topics[2], topics[1]] }
const failed = { ...receipt, status: '0x0', logs: [] }

test('T02 lookup preserves only the selected Transfer and public archive fields', async t => {
  const precision = {
    ...token, source: 'Alchemy Ethereum Archive RPC', chainId: '0x1', method: 'eth_call',
    stateReference: 'endOfBlock', blockNumber: log.blockNumber,
    parentBlockNumber: '0x185750d', parentBlockHash: '0x' + 'd'.repeat(64),
    limitation: 'Matching block-end values cannot exclude changes during transaction execution.'
  }
  const data = withLogs(other, { ...log, debug: 'private' })
  data.token = { ...precision, url: 'private' }
  t.mock.method(globalThis, 'fetch', async () => Response.json(data))
  const result = await lookupDirect(claim, new AbortController().signal)
  assert.equal(result.outcome, 'Supports')
  assert.deepEqual(result.precision, precision)
  assert.deepEqual(result.claim, claim)
  assert.ok(result.limitations.includes(precision.limitation))
  assert.equal(result.event.logIndex, log.logIndex)
  assert.equal(result.event.transactionHash, result.reference.transactionHash)
  assert.equal(result.event.blockHash, result.reference.blockHash)
  assert.equal(result.event.transactionIndex, result.reference.transactionIndex)
  assert.equal(result.observations.sender.observed, claim.sender.toLowerCase())
  assert.equal(result.observations.recipient.observed, claim.recipient.toLowerCase())
  assert.deepEqual(result.observations.amount, { claimed: '100000000', observed: '100000000' })
  assert.ok(!JSON.stringify(result).includes('private'))
  assert.deepEqual(result, await lookupDirect(claim, new AbortController().signal))
})

test('unverified precision leaves the claimed token text but no base units or event', async t => {
  const data = { ...evidence, token: { ...token, parentDecimals: 8, source: 'https://example.invalid/private' } }
  t.mock.method(globalThis, 'fetch', async () => Response.json(data))
  const result = await lookupDirect(claim, new AbortController().signal)
  assert.equal(result.outcome, 'Insufficient evidence')
  assert.equal(result.claim.amount, '100')
  assert.equal(result.reference.transactionHash, claim.hash)
  assert.equal(result.precision.verified, false)
  assert.equal(result.decimals, null)
  assert.deepEqual(result.observations.amount, { claimed: null, observed: null })
  assert.equal(result.event, undefined)
  assert.equal(result.reason, result.reasons[0].message)
  assert.ok(!JSON.stringify(result).includes('private'))
})

test('failed ERC-20 execution never borrows the outer transaction parties or amount', async t => {
  t.mock.method(globalThis, 'fetch', async () => Response.json({ ...evidence, receipt: failed }))
  const result = await lookupDirect(claim, new AbortController().signal)
  assert.equal(result.outcome, 'Contradicts')
  assert.equal(result.reasons[0].code, 'EXECUTION_FAILED')
  assert.equal(result.reference.receiptStatus, '0x0')
  assert.equal(result.observations.execution.observed, false)
  assert.equal(result.precision, null)
  for (const field of ['sender', 'recipient', 'amount', 'contract']) {
    assert.equal(result.observations[field].observed, null)
  }
})

test('ambiguous events retain verified precision without selecting an event', async t => {
  t.mock.method(globalThis, 'fetch', async () => Response.json(withLogs(log, second)))
  const result = await lookupDirect(claim, new AbortController().signal)
  assert.equal(result.outcome, 'Insufficient evidence')
  assert.equal(result.precision.verified, true)
  assert.equal(result.event, undefined)
  assert.deepEqual(result.observations.amount, { claimed: '100000000', observed: null })
})

test('form lookup sends only the hash and contract and keeps precision metadata', async t => {
  const signal = new AbortController().signal
  t.mock.method(globalThis, 'fetch', async (path, options) => {
    assert.equal(path, '/api/transactions/' + claim.hash + '?contract=' + contract)
    assert.equal(options.signal, signal)
    return Response.json(evidence)
  })
  const result = await lookupDirect(claim, signal)
  assert.deepEqual(result.checks, matches)
  assert.deepEqual(result.precision, token)
})

test('excess precision is a field error even without a matching transfer', async t => {
  t.mock.method(globalThis, 'fetch', async () => Response.json(withLogs()))
  const result = await lookupDirect({ ...claim, amount: '100.0000001' }, new AbortController().signal)
  assert.match(result.amountError, /6 decimal places/)
  assert.equal(result.outcome, undefined)
})

test('ETH retains its original route and five checks', async t => {
  t.mock.method(globalThis, 'fetch', async path => {
    assert.equal(path, '/api/transactions/' + claim.hash)
    return Response.json({ ...evidence, transaction: { ...transaction, value: '0x1' } })
  })
  const result = await lookupDirect({ ...claim, asset: 'ETH', sender: transaction.from,
    recipient: contract, amount: '0.000000000000000001' }, new AbortController().signal)
  assert.equal(result.outcome, 'Supports')
  assert.equal(Object.keys(result.checks).length, 5)
})

test('404 leaves six unavailable checks while 502 is a technical failure', async t => {
  const statuses = [404, 502]
  t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: statuses.shift() }))
  const signal = new AbortController().signal
  const result = await lookupDirect(claim, signal)
  assert.equal(result.outcome, 'Insufficient evidence')
  assert.deepEqual(Object.values(result.checks), Array(6).fill(null))
  await assert.rejects(lookupDirect(claim, signal), /Lookup failed/)
})

test('a late response cannot produce a stale verdict after cancellation', async t => {
  const controller = new AbortController()
  t.mock.method(globalThis, 'fetch', async () => Response.json(evidence))
  const pending = lookupDirect(claim, controller.signal)
  controller.abort()
  await assert.rejects(pending, { name: 'AbortError' })
})

function withLogs(...logs) {
  return { ...evidence, receipt: { ...receipt, logs } }
}

function encode(value) {
  return '0x' + value.toString(16).padStart(64, '0')
}

test('T02 offline uses the event and keeps the selected reference', () => {
  const result = verifyDirectErc20({ ...claim, contract: contract.toLowerCase() }, evidence)
  assert.equal(result.outcome, 'Supports')
  assert.deepEqual(result.checks, matches)
  assert.equal(result.event.logIndex, log.logIndex)
  assert.equal(result.event.amountBaseUnits, '100000000')
})

for (const [field, changes] of [
  ['sender', { sender: transaction.from }],
  ['recipient', { recipient: contract }],
  ['amount', { amount: '100.000001' }],
  ['timeWindow', { end: '2026-07-13T11:40:47' }]
]) {
  test('single mismatch: ' + field, () => {
    const result = verifyDirectErc20({ ...claim, ...changes }, evidence)
    assert.equal(result.outcome, 'Contradicts')
    assert.deepEqual(result.checks, { ...matches, [field]: false })
  })
}

test('includes UTC start and permits insignificant trailing zeros', () => {
  const input = { ...claim, amount: '100.0000000', start: '2026-07-13T11:40:47' }
  assert.equal(verifyDirectErc20(input, evidence).outcome, 'Supports')
})

test('rejects invalid claims and excess precision without rounding', () => {
  for (const changes of [{ asset: 'ETH' }, { type: 'twoStep' }, { amount: '0' }, { hash: '0x1' }]) {
    assert.throws(() => verifyDirectErc20({ ...claim, ...changes }, evidence), TypeError)
  }
  assert.throws(() => verifyDirectErc20({ ...claim, amount: '100.0000001' }, evidence), RangeError)
})

for (const decimals of [0, 8, 18, 255]) {
  test('exact large base-unit values with decimals ' + decimals, () => {
    const raw = 9007199254740993n
    const digits = raw.toString().padStart(decimals + 1, '0')
    const amount = decimals ? digits.slice(0, -decimals) + '.' + digits.slice(-decimals) : digits
    for (const delta of [0n, 1n]) {
      const data = withLogs({ ...log, data: encode(raw + delta) })
      data.token = { ...token, decimals, parentDecimals: decimals, blockDecimals: decimals, source: 'Synthetic test' }
      assert.equal(verifyDirectErc20({ ...claim, amount }, data).outcome, delta ? 'Contradicts' : 'Supports')
    }
  })
}

for (const changes of [
  { decimals: undefined }, { decimals: null }, { decimals: '6' }, { decimals: -1 },
  { decimals: 256 }, { decimals: 6.1 }, { contract: claim.sender }, { blockHash: claim.hash },
  { source: ' ' }, { verified: false }, { verified: undefined },
  { parentDecimals: undefined }, { blockDecimals: undefined },
  { parentDecimals: null }, { blockDecimals: null },
  { parentDecimals: '6' }, { blockDecimals: '6' },
  { parentDecimals: 8 }, { blockDecimals: 8 }, { parentDecimals: 8, blockDecimals: 8 }
]) {
  test('unreliable token metadata ' + Object.entries(changes).join(), () => {
    const data = { ...evidence, token: { ...token, ...changes } }
    assert.equal(verifyDirectErc20(claim, data).outcome, 'Insufficient evidence')
  })
}

for (const [name, data] of [
  ['absent evidence', null],
  ['missing metadata', { ...evidence, token: undefined }],
  ['wrong chain', { ...evidence, transaction: { ...transaction, chainId: '0x2' } }],
  ['missing time', { ...evidence, timestamp: null }],
  ['missing logs', { ...evidence, receipt: { ...receipt, logs: undefined } }],
  ['no events', withLogs()],
  ['different contract', withLogs({ ...log, address: claim.sender })],
  ['missing entry', withLogs(log, null)],
  ['malformed candidate', withLogs(log, { ...second, data: '0x' })],
  ['removed event', withLogs(log, { ...second, removed: true })],
  ['wrong hash', withLogs({ ...log, transactionHash: log.blockHash })],
  ['wrong block hash', withLogs({ ...log, blockHash: claim.hash })],
  ['wrong block number', withLogs({ ...log, blockNumber: '0x1' })],
  ['wrong transaction index', withLogs({ ...log, transactionIndex: '0x2' })],
  ['duplicate index', withLogs(log, log)],
  ['duplicate across contracts', withLogs(second, { ...log, address: claim.sender, logIndex: '0x1A' })],
  ['unlinked unrelated event', withLogs(log, { ...other, address: claim.sender, blockHash: claim.hash })],
  ['two exact events', withLogs(log, second)],
  ['no unique parties', withLogs(other, { ...other, logIndex: '0x13' })],
  ['separate amounts never summed', withLogs(
    { ...log, data: encode(40000000n) }, { ...second, data: encode(60000000n) })],
  ['failed with logs', { ...evidence, receipt: { ...failed, logs: [log] } }],
  ['failed with wrong hash', { ...evidence, receipt: { ...failed, transactionHash: log.blockHash } }]
]) {
  test('insufficient: ' + name, () => {
    const result = verifyDirectErc20(claim, data)
    assert.equal(result.outcome, 'Insufficient evidence')
    assert.ok(result.reason)
    assert.ok(Object.values(result.checks).every(value => value === null))
  })
}

test('selects by unique parties even when the amount differs', () => {
  const result = verifyDirectErc20({ ...claim, amount: '99' }, withLogs(other, log))
  assert.equal(result.outcome, 'Contradicts')
  assert.deepEqual(result.checks, { ...matches, amount: false })
})

test('selects a unique exact event among transfers with identical parties', () => {
  const result = verifyDirectErc20(claim, withLogs({ ...log, data: encode(1n) }, second))
  assert.equal(result.outcome, 'Supports')
  assert.equal(result.event.logIndex, second.logIndex)
})

test('linked failure contradicts execution without requiring token metadata', () => {
  const result = verifyDirectErc20(claim, { ...evidence, receipt: failed, token: undefined })
  assert.equal(result.outcome, 'Contradicts')
  assert.deepEqual(result.checks, {
    contract: null, sender: null, recipient: null, amount: null, execution: false, timeWindow: true
  })
})

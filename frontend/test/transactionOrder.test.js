import { test } from 'node:test'
import assert from 'node:assert/strict'
import { compareTransactionOrder } from '../src/transactionOrder.js'

// Synthetic B02 results with matching transaction and receipt references.
const early = '2026-06-10T10:01:23.000Z'
const late = '2026-06-10T10:01:35.000Z'
const firstHash = '0x' + 'ab'.repeat(32)
const firstBlockHash = '0x' + 'cd'.repeat(32)

function evidence({ hash = '0x' + 'ef'.repeat(32), blockNumber = '0x10',
  blockHash = '0x' + '12'.repeat(32), transactionIndex = '0x0', timestamp = late } = {}) {
  const position = { blockNumber, blockHash, transactionIndex }
  return {
    transaction: {
      ...position, hash, chainId: '0x1', value: '0x1',
      from: '0x' + '1'.repeat(40), to: '0x' + '2'.repeat(40)
    },
    receipt: { ...position, transactionHash: hash, status: '0x1' },
    timestamp
  }
}

const block = { blockNumber: '0x9', blockHash: firstBlockHash, timestamp: early }
const first = evidence({ ...block, hash: firstHash, transactionIndex: '0x9' })
const second = evidence()

function checkBothOrders(a, b) {
  assert.equal(compareTransactionOrder(a, b), true)
  assert.equal(compareTransactionOrder(b, a), false)
}

test('block height takes precedence over index in both directions', () => {
  checkBothOrders(first, second)
})

test('same block uses numeric indices, ignoring hex case and leading zeros', () => {
  const later = evidence({ ...block, blockNumber: '0x009',
    blockHash: '0x' + 'CD'.repeat(32), transactionIndex: '0x10' })
  later.receipt.transactionIndex = '0x0010'
  checkBothOrders(first, later)
})

test('adjacent heights above the safe integer range remain distinct', () => {
  const a = evidence({ ...block, hash: firstHash, blockNumber: '0x20000000000000' })
  checkBothOrders(a, evidence({ blockNumber: '0x20000000000001' }))
})

test('adjacent indices above the safe integer range remain distinct', () => {
  const a = evidence({ ...block, hash: firstHash, transactionIndex: '0x20000000000000' })
  checkBothOrders(a, evidence({ ...block, transactionIndex: '0x20000000000001' }))
})

test('a failed receipt can still establish transaction order', () => {
  const failed = evidence()
  failed.receipt.status = '0x0'
  checkBothOrders(first, failed)
})

for (const [name, other] of [
  ['missing evidence', null],
  ['missing transaction', { ...second, transaction: undefined }],
  ['missing receipt', { ...second, receipt: null }],
  ['duplicate transaction hash', evidence({ hash: '0x' + 'AB'.repeat(32) })],
  ['malformed transaction hash on both records', evidence({ hash: '0x1' })],
  ['receipt for another transaction', { ...second, receipt: { ...second.receipt, transactionHash: firstHash } }],
  ['conflicting receipt index', { ...second, receipt: { ...second.receipt, transactionIndex: '0x1' } }],
  ['wrong chain', { ...second, transaction: { ...second.transaction, chainId: '0x2' } }],
  ['identical position', evidence({ ...block, transactionIndex: '0x9' })],
  ['identical position with padding', evidence({ ...block, blockNumber: '0x09', transactionIndex: '0x009' })],
  ['same height with conflicting hashes', evidence({ blockNumber: '0x9', timestamp: early })],
  ['same hash at different heights', evidence({ blockHash: firstBlockHash })],
  ['same block with conflicting times', evidence({ ...block, timestamp: late })],
  ['different blocks with identical times', evidence({ timestamp: early })],
  ['time decreases as height increases', evidence({ timestamp: '2026-06-10T10:01:22.000Z' })],
  ['missing block hash', evidence({ blockHash: null })],
  ['invalid block hash', evidence({ blockHash: '0xab' })],
  ['missing block number', evidence({ blockNumber: null })],
  ['decimal block number', evidence({ blockNumber: '10' })],
  ['oversized height', evidence({ blockNumber: '0x' + '1'.repeat(65) })],
  ['missing index in different blocks', evidence({ transactionIndex: null })],
  ['non-hex index', evidence({ ...block, transactionIndex: '0xzz' })],
  ['numeric index', evidence({ ...block, transactionIndex: 0 })],
  ['missing time', evidence({ timestamp: null })],
  ['invalid calendar date', evidence({ timestamp: '2026-06-31T10:01:23.000Z' })]
]) {
  test('unknown order in both directions: ' + name, () => {
    assert.equal(compareTransactionOrder(first, other), null)
    assert.equal(compareTransactionOrder(other, first), null)
  })
}

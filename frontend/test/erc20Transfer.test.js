import { test } from 'node:test'
import assert from 'node:assert/strict'
import { decodeTransferLogs } from '../src/erc20Transfer.js'
import { contract, references, topics, log } from './tx2Fixture.js'

test('decodes TX2 parties, raw amount and references with case-insensitive filtering', () => {
  assert.deepEqual(decodeTransferLogs([log], contract.toLowerCase()), {
    status: 'complete',
    entries: [{
      kind: 'transfer', contract, ...references,
      sender: '0x68d56baec4934775797599d435b5c2548d10c711',
      recipient: '0xfa7c7aac05b98bbbf552e0086e63378fe603ed0d',
      amountBaseUnits: '100000000'
    }]
  })
})

test('rejects invalid target contracts before inspecting evidence', () => {
  for (const invalid of [null, [contract], contract.slice(1), contract + '0', '0x' + 'g'.repeat(40)]) {
    assert.throws(() => decodeTransferLogs([], invalid), TypeError)
  }
})

test('distinguishes absent, invalid and empty log collections', () => {
  for (const absent of [null, undefined]) {
    assert.deepEqual(decodeTransferLogs(absent, contract), { status: 'missing', entries: [] })
  }
  assert.deepEqual(decodeTransferLogs({}, contract), { status: 'malformed', entries: [] })
  assert.deepEqual(decodeTransferLogs([], contract), { status: 'complete', entries: [] })
})

test('keeps exact zero and maximum uint256 as separate transfers', () => {
  const result = decodeTransferLogs([
    { ...log, data: '0x' + '0'.repeat(64) },
    { ...log, logIndex: '0x13', data: '0x' + 'f'.repeat(64) }
  ], contract)
  assert.equal(result.status, 'complete')
  assert.deepEqual(result.entries.map(entry => entry.amountBaseUnits),
    ['0', (2n ** 256n - 1n).toString()])
})

test('preserves positions and flags incomplete evidence alongside a valid transfer', () => {
  const result = decodeTransferLogs([
    { ...log, address: '0x' + 'f'.repeat(40) },
    { ...log, topics: ['0x' + 'a'.repeat(64)] },
    null, log, { ...log, data: '0x' }
  ], contract)
  assert.equal(result.status, 'incomplete')
  assert.deepEqual(result.entries.map(entry => entry.kind),
    ['unrelated', 'unrelated', 'missing', 'transfer', 'malformed'])
})

for (const [name, field, value] of [
  ['invalid emitter', 'address', contract.slice(0, -1)],
  ['missing topics', 'topics', undefined],
  ['missing signature', 'topics', []],
  ['truncated signature', 'topics', [topics[0].slice(0, -1), ...topics.slice(1)]],
  ['missing recipient', 'topics', topics.slice(0, 2)],
  ['extra indexed value', 'topics', [...topics, log.data]],
  ['nonzero sender padding', 'topics', [topics[0], '0x1' + topics[1].slice(3), topics[2]]],
  ['invalid recipient', 'topics', [topics[0], topics[1], topics[2].slice(0, -1) + 'z']],
  ['missing data', 'data', undefined],
  ['short data', 'data', '0x01'],
  ['oversized data', 'data', log.data + '00'],
  ['non-hex data', 'data', log.data.slice(0, -1) + 'g'],
  ['array as data', 'data', [log.data]],
  ['removed log', 'removed', true],
  ['missing transaction hash', 'transactionHash', undefined],
  ['short block hash', 'blockHash', '0xab'],
  ['invalid block number', 'blockNumber', '0x'],
  ['negative transaction index', 'transactionIndex', '-1'],
  ['missing log index', 'logIndex', null]
]) {
  test('flags ' + name, () => {
    assert.deepEqual(decodeTransferLogs([{ ...log, [field]: value }], contract), {
      status: 'incomplete', entries: [{ kind: 'malformed', field }]
    })
  })
}

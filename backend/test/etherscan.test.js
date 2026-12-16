import assert from 'node:assert/strict'
import { test } from 'node:test'
import { getTransactionByHash, getTransactionReceipt, getBlockTimestamp, getTransactionData } from '../src/etherscan.js'

const hash = '0xb34bbd6f3b174394e2e3aee3e441270da85482a38c82ba6ed4f69364fa649c11'
const blockNumber = '0x181d6ab'
const receipt = { transactionHash: hash, blockNumber, status: '0x1' }
const timestamp = '0x' + (Date.parse('2026-06-10T10:01:23Z') / 1000).toString(16)
const block = { number: blockNumber, timestamp }

process.env.ETHERSCAN_API_KEY = 'test'

function respond(t, result) {
  t.mock.method(globalThis, 'fetch', async () => Response.json({ result }))
}

test('receipt preserves successful and failed execution', async t => {
  respond(t, receipt)
  assert.deepEqual(await getTransactionReceipt(hash), receipt)
  respond(t, { ...receipt, status: '0x0' })
  assert.equal((await getTransactionReceipt(hash)).status, '0x0')
})

test('block timestamp is UTC', async t => {
  respond(t, block)
  assert.equal(await getBlockTimestamp(blockNumber), '2026-06-10T10:01:23.000Z')
})

test('pending transaction has no receipt or block time', async t => {
  respond(t, { hash, blockNumber: null })
  const tx = await getTransactionByHash(hash)
  respond(t, null)
  assert.equal(await getTransactionReceipt(hash), null)
  assert.equal(await getBlockTimestamp(tx.blockNumber), null)
  assert.equal(await getBlockTimestamp(blockNumber), null)
  respond(t, { ...receipt, blockNumber: null })
  assert.equal(await getTransactionReceipt(hash), null)
})

test('rejects mismatched identifiers and incomplete data', async t => {
  respond(t, { ...receipt, transactionHash: 'wrong' })
  await assert.rejects(getTransactionReceipt(hash), /hash/)
  respond(t, { transactionHash: hash, blockNumber })
  await assert.rejects(getTransactionReceipt(hash), /status/)
  respond(t, { ...block, number: '0x2' })
  await assert.rejects(getBlockTimestamp(blockNumber), /block number/)
  respond(t, { number: blockNumber })
  await assert.rejects(getBlockTimestamp(blockNumber), /timestamp/)
  respond(t, { ...block, timestamp: '0xffffffffffffffff' })
  await assert.rejects(getBlockTimestamp(blockNumber), /range/)
})

test('provider errors are distinct from unavailable data', async t => {
  t.mock.method(globalThis, 'fetch', async () => Response.json({ error: {}, result: null }))
  await assert.rejects(getTransactionReceipt(hash), /API error/)
  t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 429 }))
  await assert.rejects(getBlockTimestamp(blockNumber), /HTTP 429/)
  respond(t, undefined)
  await assert.rejects(getTransactionReceipt(hash), /Missing Etherscan result/)
})

const blockHash = '0x' + 'a'.repeat(64)
const otherHash = '0x' + 'b'.repeat(64)
const position = { blockNumber, blockHash, transactionIndex: '0x0' }
const tx = { ...position, hash, chainId: '0x1' }
const minedReceipt = { ...position, ...receipt }
const minedBlock = { ...block, hash: blockHash, transactions: [hash] }

function simulate(t, transaction, receipt, block) {
  const results = [transaction, receipt, block]
  return t.mock.method(globalThis, 'fetch', async url => {
    assert.equal(url.searchParams.get('chainid'), '1')
    return Response.json({ result: results.shift() })
  })
}

test('links Mainnet responses and preserves failed execution', async t => {
  const failed = { ...minedReceipt, status: '0x0' }
  simulate(t, tx, failed, minedBlock)
  assert.deepEqual(await getTransactionData(hash), {
    transaction: tx, receipt: failed, timestamp: '2026-06-10T10:01:23.000Z'
  })
})

test('stops when pending or unavailable', async t => {
  const fetch = simulate(t, { ...tx, blockNumber: null })
  assert.equal(await getTransactionData(hash), null)
  assert.equal(fetch.mock.callCount(), 1)
  simulate(t, tx, null)
  assert.equal(await getTransactionData(hash), null)
  simulate(t, tx, minedReceipt, null)
  assert.equal(await getTransactionData(hash), null)
})

for (const [name, transaction, result, header, error] of [
  ['wrong chain', { ...tx, chainId: '0x2' }, minedReceipt, minedBlock, /chain ID/],
  ['missing chain', { ...tx, chainId: undefined }, minedReceipt, minedBlock, /chain ID/],
  ['receipt chain', tx, { ...minedReceipt, chainId: '0x2' }, minedBlock, /chain ID/],
  ['block chain', tx, minedReceipt, { ...minedBlock, chainId: '0x2' }, /chain ID/],
  ['transaction hash', { ...tx, hash: otherHash }, minedReceipt, minedBlock, /hash/],
  ['receipt hash', tx, { ...minedReceipt, transactionHash: otherHash }, minedBlock, /hash/],
  ['receipt number', tx, { ...minedReceipt, blockNumber: '0x2' }, minedBlock, /block number/],
  ['receipt block hash', tx, { ...minedReceipt, blockHash: otherHash }, minedBlock, /block hash/],
  ['missing block hash', tx, { ...minedReceipt, blockHash: undefined }, minedBlock, /block hash/],
  ['block hash', tx, minedReceipt, { ...minedBlock, hash: otherHash }, /block hash/],
  ['receipt index', tx, { ...minedReceipt, transactionIndex: '0x1' }, minedBlock, /index/],
  ['missing list', tx, minedReceipt, { ...minedBlock, transactions: undefined }, /index/],
  ['wrong position', tx, minedReceipt, { ...minedBlock, transactions: [otherHash, hash] }, /hash/]
]) {
  test('rejects ' + name, async t => {
    simulate(t, transaction, result, header)
    await assert.rejects(getTransactionData(hash), error)
  })
}

test('reports rate limits even with HTTP 200', async t => {
  t.mock.method(globalThis, 'fetch', async () => Response.json({ status: '0', result: 'Max rate limit reached' }))
  await assert.rejects(getTransactionData(hash), /rate limit/)
})

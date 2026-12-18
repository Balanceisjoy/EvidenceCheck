import assert from 'node:assert/strict'
import { once } from 'node:events'
import { after, before, test } from 'node:test'
import { server } from '../src/server.js'

// Keep real HTTP for the local server. Mock only the outbound Etherscan calls.
const localFetch = globalThis.fetch
const hash = '0x' + 'aB'.repeat(32)
const path = '/api/transactions/' + hash
const position = { blockNumber: '0x1', blockHash: '0x' + 'c'.repeat(64), transactionIndex: '0x0' }
const transaction = {
  ...position, hash, chainId: '0x1', value: '0x1',
  from: '0x' + 'a'.repeat(40), to: '0x' + 'b'.repeat(40)
}
const receipt = { ...position, transactionHash: hash, status: '0x1', contractAddress: null }
const block = { number: '0x1', hash: position.blockHash, transactions: [hash], timestamp: '0x1' }
const originalKey = process.env.ETHERSCAN_API_KEY
let base

before(async () => {
  process.env.ETHERSCAN_API_KEY = 'dummy-test-key'
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  base = 'http://127.0.0.1:' + server.address().port
})

after(() => {
  server.close()
  if (originalKey === undefined) delete process.env.ETHERSCAN_API_KEY
  else process.env.ETHERSCAN_API_KEY = originalKey
})

function simulate(t, ...results) {
  return t.mock.method(globalThis, 'fetch', async () => Response.json({ result: results.shift() }))
}

test('health and unrelated routes do not call Etherscan', async t => {
  const outbound = simulate(t)
  const response = await localFetch(base + '/health')
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('content-type'), 'application/json')
  assert.deepEqual(await response.json(), { status: 'ok' })
  assert.equal((await localFetch(base + '/missing')).status, 404)
  assert.equal((await localFetch(base + path, { method: 'POST' })).status, 404)
  assert.equal(outbound.mock.callCount(), 0)
})

test('invalid hashes return 400 before any provider request', async t => {
  const outbound = simulate(t)
  for (const invalid of ['', hash.slice(2), hash.slice(0, -1), hash + 'a', '0x' + 'z'.repeat(64)]) {
    const response = await localFetch(base + '/api/transactions/' + invalid)
    assert.equal(response.status, 400)
    assert.deepEqual(await response.json(), { error: 'Invalid transaction hash.' })
  }
  assert.equal(outbound.mock.callCount(), 0)
})

test('returns only public evidence after three linked lookups', async t => {
  const outbound = simulate(t, { ...transaction, debug: 'dummy-test-key' }, { ...receipt, logs: [] }, block)
  const response = await localFetch(base + path)
  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), { transaction, receipt, timestamp: '1970-01-01T00:00:01.000Z' })
  assert.equal(outbound.mock.callCount(), 3)
})

test('missing and pending data have the same temporary availability message', async t => {
  for (const results of [[null], [{ ...transaction, blockNumber: null }], [transaction, null], [transaction, receipt, null]]) {
    simulate(t, ...results)
    const response = await localFetch(base + path)
    assert.equal(response.status, 404)
    assert.deepEqual(await response.json(), { error: 'Transaction data is currently unavailable or pending.' })
  }
})

test('provider failures and inconsistent data return a generic 502', async t => {
  for (const failure of [
    () => { throw new Error('private details dummy-test-key') },
    () => new Response('private details', { status: 429 }),
    () => Response.json({ error: { message: 'private details' } }),
    () => Response.json({ result: { ...transaction, hash: position.blockHash } })
  ]) {
    t.mock.method(globalThis, 'fetch', failure)
    const response = await localFetch(base + path)
    assert.equal(response.status, 502)
    assert.deepEqual(await response.json(), { error: 'Could not retrieve transaction data.' })
  }
})

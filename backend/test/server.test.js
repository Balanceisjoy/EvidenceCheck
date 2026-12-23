import assert from 'node:assert/strict'
import { once } from 'node:events'
import { after, before, test } from 'node:test'
import { server } from '../src/server.js'
import { verifyDirectErc20 } from '../../frontend/src/verifyDirectErc20.js'
import { log, contract } from '../../frontend/test/tx2Fixture.js'

// Keep real HTTP for the local server. Mock outbound provider calls.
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

const tokenPath = path + '?contract=' + contract

test('rejects invalid and ambiguous contract queries before lookup', async t => {
  const outbound = simulate(t)
  for (const query of ['', contract.slice(2), contract + 'a', '0x' + 'z'.repeat(40),
    contract + '&contract=' + contract, contract + '&other=1', contract + '?extra']) {
    assert.equal((await localFetch(base + path + '?contract=' + query)).status, 400)
  }
  assert.equal(outbound.mock.callCount(), 0)
})

test('returns public receipt logs and unverified metadata without archive configuration', async t => {
  t.mock.property(process, 'env', { ETHERSCAN_API_KEY: 'test' })
  const event = { ...log, ...position, transactionHash: hash }
  const outbound = simulate(t, transaction, { ...receipt, logs: [{ ...event, debug: 'private' }] },
    block)
  const response = await localFetch(base + tokenPath)
  assert.equal(response.status, 200)
  const data = await response.json()
  assert.deepEqual(data.receipt.logs, [event])
  assert.equal(data.token.verified, false)
  assert.equal(data.token.decimals, null)
  assert.equal(outbound.mock.callCount(), 3)
  const result = verifyDirectErc20({
    type: 'direct', asset: 'ERC-20', contract, hash, amount: '100',
    sender: '0x' + event.topics[1].slice(-40), recipient: '0x' + event.topics[2].slice(-40),
    start: '1970-01-01T00:00', end: '1970-01-02T00:00'
  }, data)
  assert.equal(result.outcome, 'Insufficient evidence')
  assert.match(result.reason, /decimals/)
})

for (const [parent, current, expected] of [
  [6, 6, 'Supports'], [8, 6, 'Insufficient evidence'],
  [null, 6, 'Insufficient evidence'], [6, null, 'Insufficient evidence']
]) {
  test('endpoint and verifier with precision ' + parent + ' / ' + current, async t => {
    t.mock.property(process, 'env', {
      ETHERSCAN_API_KEY: 'test', ETHEREUM_ARCHIVE_RPC_URL: 'https://example.invalid/private-path'
    })
    const event = { ...log, ...position, transactionHash: hash }
    const primary = [transaction, { ...receipt, logs: [event] }, block]
    const encode = n => n === null ? '0x' : '0x' + n.toString(16).padStart(64, '0')
    const archive = ['0x1', { ...block, parentHash: '0x' + 'd'.repeat(64) }, encode(parent), encode(current)]
    t.mock.method(globalThis, 'fetch', async (url, options) => {
      if (url.hostname === 'api.etherscan.io') return Response.json({ result: primary.shift() })
      const { id } = JSON.parse(options.body)
      return Response.json({ jsonrpc: '2.0', id, result: archive.shift() })
    })
    const response = await localFetch(base + tokenPath)
    assert.equal(response.status, 200)
    const data = await response.json()
    assert.ok(!JSON.stringify(data).includes('private-path'))
    assert.equal(data.token.parentDecimals, parent)
    assert.equal(data.token.blockDecimals, current)
    assert.equal(data.token.verified, expected === 'Supports')
    const result = verifyDirectErc20({
      type: 'direct', asset: 'ERC-20', contract, hash, amount: '100',
      sender: '0x' + event.topics[1].slice(-40), recipient: '0x' + event.topics[2].slice(-40),
      start: '1970-01-01T00:00', end: '1970-01-02T00:00'
    }, data)
    assert.equal(result.outcome, expected)
  })
}

test('Alchemy rate limit retains Etherscan evidence but cannot establish token amount', async t => {
  t.mock.property(process, 'env', {
    ETHERSCAN_API_KEY: 'test', ETHEREUM_ARCHIVE_RPC_URL: 'https://eth-mainnet.g.alchemy.com/v2/private-path'
  })
  const event = { ...log, ...position, transactionHash: hash }
  const primary = [transaction, { ...receipt, logs: [event] }, block]
  t.mock.method(globalThis, 'fetch', async url => url.hostname === 'api.etherscan.io'
    ? Response.json({ result: primary.shift() }) : new Response('private-path', { status: 429 }))
  const response = await localFetch(base + tokenPath)
  assert.equal(response.status, 200)
  const data = await response.json()
  assert.deepEqual(data.receipt.logs, [event])
  assert.equal(data.token.decimals, null)
  assert.ok(!JSON.stringify(data).includes('private-path'))
  const result = verifyDirectErc20({
    type: 'direct', asset: 'ERC-20', contract, hash, amount: '100',
    sender: '0x' + event.topics[1].slice(-40), recipient: '0x' + event.topics[2].slice(-40),
    start: '1970-01-01T00:00', end: '1970-01-02T00:00'
  }, data)
  assert.equal(result.outcome, 'Insufficient evidence')
  assert.equal(result.checks.amount, null)
  assert.match(result.reason, /decimals/)
})

test('Etherscan rate limit on token lookup remains a 502 before Alchemy', async t => {
  t.mock.property(process, 'env', {
    ETHERSCAN_API_KEY: 'test', ETHEREUM_ARCHIVE_RPC_URL: 'https://eth-mainnet.g.alchemy.com/v2/test'
  })
  const outbound = t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 429 }))
  const response = await localFetch(base + tokenPath)
  assert.equal(response.status, 502)
  assert.deepEqual(await response.json(), { error: 'Could not retrieve transaction data.' })
  assert.equal(outbound.mock.callCount(), 1)
  assert.equal(outbound.mock.calls[0].arguments[0].hostname, 'api.etherscan.io')
})

test('preserves contradictory logs on failed execution and skips metadata', async t => {
  const logs = [null, { data: '0x' }, log]
  const outbound = simulate(t, transaction, { ...receipt, status: '0x0', logs }, block)
  const data = await (await localFetch(base + tokenPath)).json()
  assert.deepEqual(data.receipt.logs, logs)
  assert.equal(data.token, undefined)
  assert.equal(outbound.mock.callCount(), 3)
})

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

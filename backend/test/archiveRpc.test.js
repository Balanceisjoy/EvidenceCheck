import { test } from 'node:test'
import assert from 'node:assert/strict'
import { getHistoricalTokenDecimals } from '../src/archiveRpc.js'

const contract = '0x' + '1'.repeat(40)
const tx = {
  chainId: '0x1', hash: '0x' + 'a'.repeat(64), blockNumber: '0x10',
  blockHash: '0x' + 'b'.repeat(64), transactionIndex: '0x0'
}
const block = {
  number: tx.blockNumber, hash: tx.blockHash, parentHash: '0x' + 'c'.repeat(64), transactions: [tx.hash]
}
const six = '0x' + '6'.padStart(64, '0')

function simulate(t, results, endpoint = 'https://eth-mainnet.g.alchemy.com/v2/test-only') {
  t.mock.property(process, 'env', { ETHEREUM_ARCHIVE_RPC_URL: endpoint })
  const calls = []
  t.mock.method(globalThis, 'fetch', async (_, options) => {
    const call = JSON.parse(options.body)
    calls.push(call)
    const value = results.shift()
    if (value instanceof Error) throw value
    if (value instanceof Response) return value
    return Response.json({ jsonrpc: '2.0', id: call.id, result: value })
  })
  return calls
}

for (const n of [0, 6, 255]) {
  test('binds both canonical block calls and accepts matching uint8 ' + n, async t => {
    const word = '0x' + n.toString(16).padStart(64, '0')
    const calls = simulate(t, ['0x1', block, word, word])
    const token = await getHistoricalTokenDecimals(contract, tx)
    assert.equal(token.verified, true)
    assert.equal(token.decimals, n)
    assert.equal(token.source, 'Alchemy Ethereum Archive RPC')
    assert.equal(token.parentBlockNumber, '0xf')
    assert.equal(token.blockHash, block.hash)
    assert.equal(token.stateReference, 'endOfBlock')
    assert.deepEqual(calls.map(c => c.method), ['eth_chainId', 'eth_getBlockByNumber', 'eth_call', 'eth_call'])
    assert.deepEqual(calls[1].params, ['0x10', false])
    assert.deepEqual(calls.slice(2).map(c => c.params), [block.parentHash, block.hash].map(blockHash =>
      [{ to: contract, data: '0x313ce567' }, { blockHash, requireCanonical: true }]))
  })
}

for (const [name, chain, header] of [
  ['wrong chain', '0x2', block],
  ['missing block', '0x1', null],
  ['wrong height', '0x1', { ...block, number: '0xf' }],
  ['wrong hash', '0x1', { ...block, hash: tx.hash }],
  ['wrong position', '0x1', { ...block, transactions: [block.hash, tx.hash] }],
  ['missing parent', '0x1', { ...block, parentHash: null }],
  ['self parent', '0x1', { ...block, parentHash: block.hash }]
]) {
  test('rejects ' + name + ' before decimals lookup', async t => {
    const calls = simulate(t, [chain, header])
    const token = await getHistoricalTokenDecimals(contract, tx)
    assert.equal(token.verified, false)
    assert.ok(!calls.some(call => call.method === 'eth_call'))
  })
}

for (const [name, invalid] of [
  ['empty', '0x'], ['short', '0x06'], ['null', null], ['non-hex', '0x' + 'g'.repeat(64)],
  ['overflow', '0x' + '100'.padStart(64, '0')],
  ['wrong ID', Response.json({ jsonrpc: '2.0', id: 99, result: six })],
  ['revert', Response.json({ jsonrpc: '2.0', id: 4, error: { code: 3 } })],
  ['unsupported selector', Response.json({ jsonrpc: '2.0', id: 4, error: { code: -32602 } })],
  ['missing block', Response.json({ jsonrpc: '2.0', id: 4, error: { code: -32000, message: 'block not found' } })],
  ['pruned state', Response.json({ jsonrpc: '2.0', id: 4, error: { message: 'missing trie node' } })]
]) {
  test('no fallback for ' + name, async t => {
    const calls = simulate(t, ['0x1', block, six, invalid])
    const token = await getHistoricalTokenDecimals(contract, tx)
    assert.equal(token.decimals, null)
    assert.equal(token.verified, false)
    assert.equal(calls.length, 4)
    assert.ok(!JSON.stringify(calls).includes('latest'))
  })
}

test('rejects insecure URLs and invalid contracts before lookup', async t => {
  t.mock.property(process, 'env', { ETHEREUM_ARCHIVE_RPC_URL: 'http://example.invalid/private' })
  await assert.rejects(getHistoricalTokenDecimals('0x1', tx), TypeError)
  await assert.rejects(getHistoricalTokenDecimals(contract, tx), /Invalid archive RPC configuration/)
})

for (const [name, failure] of [
  ['timeout', new Error('test-only')], ['rate limit', new Response('test-only', { status: 429 })],
  ['access denied', Response.json({ jsonrpc: '2.0', id: 1, error: { code: -32000, message: 'test-only' } })]
]) {
  test('Alchemy ' + name + ' leaves precision unavailable without exposing details', async t => {
    const calls = simulate(t, [failure])
    const token = await getHistoricalTokenDecimals(contract, tx)
    assert.equal(token.source, 'Alchemy Ethereum Archive RPC')
    assert.equal(token.verified, false)
    assert.equal(token.decimals, null)
    assert.ok(!JSON.stringify(token).includes('test-only'))
    assert.equal(calls.length, 1)
  })
}

test('other archive provider transport errors remain sanitized technical errors', async t => {
  simulate(t, [new Error('private')], 'https://example.invalid/private')
  await assert.rejects(getHistoricalTokenDecimals(contract, tx), { message: 'Archive RPC request failed' })
})

for (const stage of [2, 3, 4]) {
  test('Alchemy failure at request ' + stage + ' stops without a latest-state fallback', async t => {
    const calls = simulate(t, [...['0x1', block, six].slice(0, stage - 1), new Response(null, { status: 401 })])
    const token = await getHistoricalTokenDecimals(contract, tx)
    assert.equal(token.verified, false)
    assert.equal(token.decimals, null)
    assert.equal(calls.length, stage)
    assert.deepEqual(calls.slice(2).map(call => call.params[1]),
      [block.parentHash, block.hash].slice(0, stage - 2).map(blockHash => ({ blockHash, requireCanonical: true })))
  })
}

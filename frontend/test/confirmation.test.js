import { test } from 'node:test'
import assert from 'node:assert/strict'
import { AbiCoder, id } from 'ethers'
import { checkRegistration } from '../src/confirmation.js'

const digest = id('original')
const transactionHash = id('transaction')
const sender = '0x' + '1'.repeat(40)
const contractAddress = '0xD35C872A6Bd7D36065c36EE2b54e807561B0953C'
const submission = Object.freeze({ digest, transactionHash, sender })
const calldata = name => id(name + '(bytes32)').slice(0, 10) + digest.slice(2)
const record = (exists, address, time) =>
  AbiCoder.defaultAbiCoder().encode(['bool', 'address', 'uint256'], [exists, address, time])

function fixture() {
  const common = { from: sender, to: contractAddress, blockNumber: '0x42', blockHash: id('block') }
  const tx = { ...common, hash: transactionHash, chainId: '0xaa36a7', input: calldata('register') }
  const receipt = { ...common, transactionHash, status: '0x1' }
  const responses = {
    eth_chainId: tx.chainId,
    eth_getTransactionReceipt: receipt,
    eth_getTransactionByHash: tx,
    eth_getBlockByNumber: { number: common.blockNumber, hash: common.blockHash, timestamp: '0x64' },
    eth_call: record(true, sender, 100)
  }
  const calls = []
  async function check() {
    return checkRegistration(submission, async (method, params) => {
      calls.push([method, params])
      return responses[method]
    })
  }
  return { tx, receipt, responses, calls, check }
}

test('confirmed reference requires matching transaction, receipt, block and registry record', async () => {
  const f = fixture()
  assert.deepEqual(await f.check(), {
    status: 'confirmed', reference: { chainId: 11155111, contractAddress, digest, transactionHash }
  })
  assert.deepEqual(f.calls, [
    ['eth_chainId', undefined],
    ['eth_getTransactionReceipt', [transactionHash]],
    ['eth_getTransactionByHash', [transactionHash]],
    ['eth_getBlockByNumber', ['0x42', false]],
    ['eth_call', [{ to: contractAddress, data: calldata('lookup') }, '0x42']]
  ])
})

test('pending can be rechecked without a second send', async () => {
  const f = fixture()
  f.responses.eth_getTransactionReceipt = null
  f.tx.blockNumber = null
  assert.deepEqual(await f.check(), { status: 'pending' })
  f.responses.eth_getTransactionReceipt = f.receipt
  f.tx.blockNumber = f.receipt.blockNumber
  assert.equal((await f.check()).status, 'confirmed')
  assert.ok(!f.calls.some(([method]) => method === 'eth_sendTransaction'))
})

test('a reverted receipt is failed and cannot produce a reference', async () => {
  const f = fixture()
  f.receipt.status = '0x0'
  assert.deepEqual(await f.check(), { status: 'failed' })
  assert.deepEqual(f.calls.map(([method]) => method), ['eth_chainId', 'eth_getTransactionReceipt'])
})

test('unknown transaction, missing receipt for mined transaction or invalid RPC data are unavailable', async () => {
  for (const changes of [
    { eth_getTransactionReceipt: null, eth_getTransactionByHash: null },
    { eth_getTransactionReceipt: null }, { eth_chainId: '0x1' },
    { eth_getBlockByNumber: { hash: id('block') } }, { eth_call: '0x' }
  ]) {
    const f = fixture()
    Object.assign(f.responses, changes)
    assert.deepEqual(await f.check(), { status: 'unavailable' })
  }
})

test('wrong sender, contract, chain, input or transaction identity prevents confirmation', async () => {
  for (const [target, field, value] of [
    ['tx', 'chainId', '0x1'], ['tx', 'hash', id('other')], ['tx', 'input', calldata('lookup')],
    ['tx', 'input', calldata('register') + '00'], ['tx', 'from', contractAddress], ['tx', 'to', sender],
    ['receipt', 'to', sender], ['receipt', 'from', contractAddress],
    ['receipt', 'transactionHash', id('other')], ['receipt', 'blockHash', id('other block')]
  ]) {
    const f = fixture()
    f[target][field] = value
    assert.deepEqual(await f.check(), { status: 'mismatch' }, field)
  }
})

test('missing record, another submitter or incorrect registration time prevents confirmation', async () => {
  for (const encoded of [record(false, sender, 100), record(true, contractAddress, 100), record(true, sender, 99)]) {
    const f = fixture()
    f.responses.eth_call = encoded
    assert.deepEqual(await f.check(), { status: 'mismatch' })
  }
})

test('read-only PublicNode request handles RPC errors without wallet fallback', async t => {
  const calls = []
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    const { method } = JSON.parse(options.body)
    calls.push([url, method, options.credentials])
    return Response.json({ jsonrpc: '2.0', id: 1, ...(method === 'eth_chainId'
      ? { result: '0xaa36a7' } : { error: { code: -32000 } }) })
  })
  assert.deepEqual(await checkRegistration(submission), { status: 'unavailable' })
  assert.deepEqual(calls, ['https://ethereum-sepolia-rpc.publicnode.com', 'https://sepolia.drpc.org']
    .flatMap(url => ['eth_chainId', 'eth_getTransactionReceipt'].map(method => [url, method, 'omit'])))
})

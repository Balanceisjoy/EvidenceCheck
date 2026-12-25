import { test } from 'node:test'
import assert from 'node:assert/strict'
import { AbiCoder, id, ZeroAddress } from 'ethers'
import { directResult } from '../src/directResult.js'
import { verifyDirectEth } from '../src/verifyDirectEth.js'
import { prepareExport } from '../src/reportExport.js'
import { importReport } from '../src/reportImport.js'
import { checkRegistration } from '../src/confirmation.js'
import { recheckReport } from '../src/recheck.js'

const sender = '0x' + '1'.repeat(40)
const claim = {
  type: 'direct', asset: 'ETH', amount: '1', sender, recipient: '0x' + '2'.repeat(40),
  hash: id('transfer'), start: '2026-07-13T00:00', end: '2026-07-14T00:00'
}
const result = directResult(claim, null, verifyDirectEth(claim, null))
const { file, digest } = prepareExport(result, new AbortController().signal)
const original = await importReport(file)
const contractAddress = '0xD35C872A6Bd7D36065c36EE2b54e807561B0953C'
const transactionHash = id('registration')
const reference = { chainId: 11155111, contractAddress, digest, transactionHash }
const text = JSON.stringify(reference)
const data = method => id(method + '(bytes32)').slice(0, 10) + digest.slice(2)
const record = (exists, address, time) =>
  AbiCoder.defaultAbiCoder().encode(['bool', 'address', 'uint256'], [exists, address, time])

function fixture() {
  const calls = []
  const common = { from: sender, to: contractAddress, blockNumber: '0x12', blockHash: id('block') }
  const tx = { ...common, hash: transactionHash, chainId: '0xaa36a7', input: data('register') }
  const receipt = { ...common, status: '0x1', transactionHash }
  const responses = {
    eth_chainId: tx.chainId, eth_getTransactionByHash: tx, eth_getTransactionReceipt: receipt,
    eth_getBlockByNumber: { number: common.blockNumber, hash: common.blockHash, timestamp: '0x64' },
    latest: record(true, sender, 100), '0x12': record(true, sender, 100)
  }
  function rpc(method, params) {
    calls.push([method, params])
    return responses[method === 'eth_call' ? params[1] : method]
  }
  return { calls, tx, receipt, responses, rpc }
}

test('direct registration verifies offline with mocked reads, preserving the original file and report', async () => {
  const f = fixture()
  const before = structuredClone(original)
  assert.equal(await recheckReport(original.report, text, f.rpc), 'verified')
  assert.deepEqual(original, before)
  assert.equal(await file.text(), original.text)
  assert.deepEqual(f.calls.filter(([method]) => method.startsWith('eth_getTransaction')), [
    ['eth_getTransactionReceipt', [transactionHash]], ['eth_getTransactionByHash', [transactionHash]]
  ])
  assert.ok(f.calls.every(([method]) => ['eth_chainId', 'eth_call', 'eth_getTransactionReceipt',
    'eth_getTransactionByHash', 'eth_getBlockByNumber'].includes(method)))
})

test('reformatting matches, changed amount mismatches, both lookups always use the reference key', async () => {
  const reordered = Object.fromEntries(Object.entries(original.report).reverse())
  for (const changed of [false, true]) {
    const report = structuredClone(reordered)
    if (changed) report.result.claim.amount = '2'
    const imported = await importReport(new File([JSON.stringify(report)], 'report.json'))
    const f = fixture()
    assert.equal(await recheckReport(imported.report, text, f.rpc), changed ? 'mismatch' : 'verified')
    assert.deepEqual(f.calls.filter(([m]) => m === 'eth_call'), ['latest', '0x12'].map(tag =>
      ['eth_call', [{ to: contractAddress, data: data('lookup') }, tag]]))
  }
})

test('invalid JSON, duplicate keys, extra or missing fields and unsupported identifiers never reach RPC', async () => {
  const f = fixture()
  for (const input of ['null', '[]', '{}', text.slice(1), text + ' '.repeat(4096),
    text.replace('{', '{"cha\\u0069nId":11155111,'), text.replace('11155111', '11155111.0'),
    ...[{ chainId: '11155111' }, { chainId: 1 }, { contractAddress: sender }, { sender },
      { transactionHash: undefined }, { transactionHash: '0x12' }, { digest: '0x' + 'g'.repeat(64) },
      { digest: [digest] }].map(change => JSON.stringify({ ...reference, ...change }))]) {
    assert.equal(await recheckReport(original.report, input, f.rpc), 'invalid')
  }
  assert.deepEqual(f.calls, [])
})

test('missing reference record is distinct from a modified file or RPC failure', async () => {
  const f = fixture()
  f.responses.latest = record(false, ZeroAddress, 0)
  const other = JSON.stringify({ ...reference, digest: id('missing') })
  assert.equal(await recheckReport(original.report, other, f.rpc), 'missing')
  assert.equal(f.calls.length, 2)
})

for (const target of ['tx', 'receipt']) {
  test('I06: a null destination in ' + target + ' makes the registration reference invalid', async () => {
    const f = fixture()
    f[target].to = null
    assert.equal(await recheckReport(original.report, text, f.rpc), 'invalid')
  })
}

test('delegated calls, unrelated or failed transactions and conflicting registry data cannot verify', async () => {
  for (const change of [
    f => { f.tx.to = '0xdb9b1e94b5b69df7e401ddbede43491141047db3'; f.tx.input = '0xcef6d209' + data('register').slice(2) },
    f => { f.tx.input = data('lookup') }, f => { f.tx.hash = id('unrelated') },
    f => { f.receipt.status = '0x0' }, f => { f.responses.latest = record(true, claim.recipient, 100) },
    f => { f.responses.latest = record(true, sender, 101) }, f => { f.responses['0x12'] = record(false, ZeroAddress, 0) }
  ]) {
    const f = fixture()
    change(f)
    assert.equal(await recheckReport(original.report, text, f.rpc), 'invalid')
  }
})

test('wrong RPC chain, malformed results, absent transaction, pending receipt and outage are unavailable', async () => {
  for (const change of [
    { eth_chainId: '0x1' }, { latest: '0x' }, { latest: record(false, sender, 0) },
    { eth_getTransactionByHash: null }, { eth_getTransactionReceipt: null }, { '0x12': '0x' }
  ]) {
    const f = fixture()
    Object.assign(f.responses, change)
    assert.equal(await recheckReport(original.report, text, f.rpc), 'unavailable')
  }
  assert.equal(await recheckReport(original.report, text, () => { throw new Error() }), 'unavailable')
})

function providers(t) {
  const primary = fixture()
  const fallback = fixture()
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    const { method, params } = JSON.parse(options.body)
    const source = url === 'https://ethereum-sepolia-rpc.publicnode.com' ? primary : fallback
    const result = source.rpc(method, params)
    if (source === fallback) assert.equal(url, 'https://sepolia.drpc.org')
    return Response.json({ jsonrpc: '2.0', id: 1, result })
  })
  return { primary, fallback }
}

const submission = { digest, transactionHash, sender }

test('mined transaction without receipt restarts every read on dRPC in both flows', async t => {
  const { primary, fallback } = providers(t)
  primary.responses.eth_getTransactionReceipt = null
  assert.deepEqual(await checkRegistration(submission), { status: 'confirmed', reference })
  const confirmation = ['eth_chainId', 'eth_getTransactionReceipt', 'eth_getTransactionByHash',
    'eth_getBlockByNumber', 'eth_call']
  assert.deepEqual(primary.calls.map(call => call[0]), confirmation.slice(0, 3))
  assert.deepEqual(fallback.calls.map(call => call[0]), confirmation)
  fallback.calls.length = 0
  assert.equal(await recheckReport(original.report, text), 'verified')
  assert.deepEqual(fallback.calls.map(call => call[0]), ['eth_chainId', 'eth_call', ...confirmation])
  assert.deepEqual(fallback.calls.filter(([m]) => m === 'eth_call').map(([, p]) => p[1]), ['latest', '0x12'])
})

test('complementary gaps never combine and fallback must pass historical checks', async t => {
  const { primary, fallback } = providers(t)
  primary.responses['0x12'] = '0x'
  fallback.responses.eth_getTransactionReceipt = null
  assert.equal(await recheckReport(original.report, text), 'unavailable')
  assert.deepEqual(await checkRegistration(submission), { status: 'unavailable' })
  assert.ok(fallback.calls.length)
  fallback.responses.eth_getTransactionReceipt = fallback.receipt
  fallback.responses['0x12'] = record(true, sender, 101)
  assert.equal(await recheckReport(original.report, text), 'invalid')
  assert.deepEqual(await checkRegistration(submission), { status: 'mismatch' })
})

test('success, invalid references, missing records, reverts and pending transactions stop before dRPC', async t => {
  const { primary, fallback } = providers(t)
  assert.equal(await recheckReport(original.report, '{}'), 'invalid')
  assert.deepEqual(primary.calls, [])
  assert.equal(await recheckReport(original.report, text), 'verified')
  primary.responses.latest = record(false, ZeroAddress, 0)
  assert.equal(await recheckReport(original.report, text), 'missing')
  primary.responses.latest = record(true, sender, 100)
  primary.receipt.status = '0x0'
  assert.equal(await recheckReport(original.report, text), 'invalid')
  assert.deepEqual(await checkRegistration(submission), { status: 'failed' })
  primary.responses.eth_getTransactionReceipt = null
  primary.tx.blockNumber = null
  assert.equal(await recheckReport(original.report, text), 'unavailable')
  assert.deepEqual(await checkRegistration(submission), { status: 'pending' })
  primary.tx.input = data('lookup')
  assert.equal(await recheckReport(original.report, text), 'invalid')
  assert.deepEqual(await checkRegistration(submission), { status: 'mismatch' })
  assert.deepEqual(fallback.calls, [])
})

test('a missing transaction cannot override a failed or unrelated receipt', async t => {
  const { primary, fallback } = providers(t)
  primary.responses.eth_getTransactionByHash = null
  primary.receipt.status = '0x0'
  assert.equal(await recheckReport(original.report, text), 'invalid')
  primary.receipt.status = '0x1'
  primary.receipt.transactionHash = id('other')
  assert.deepEqual(await checkRegistration(submission), { status: 'mismatch' })
  assert.deepEqual(fallback.calls, [])
})

test('an edited report still verifies only the original reference on dRPC and returns mismatch', async t => {
  const { primary, fallback } = providers(t)
  primary.responses.eth_getTransactionReceipt = null
  const edited = structuredClone(original.report)
  edited.result.claim.amount = '2'
  assert.equal(await recheckReport(edited, text), 'mismatch')
  for (const [source, tags] of [[primary, ['latest']], [fallback, ['latest', '0x12']]]) {
    assert.deepEqual(source.calls.filter(([m]) => m === 'eth_call'), tags.map(tag =>
      ['eth_call', [{ to: contractAddress, data: data('lookup') }, tag]]))
    assert.deepEqual(source.calls.filter(([m]) => m.startsWith('eth_getTransaction')), [
      ['eth_getTransactionReceipt', [transactionHash]], ['eth_getTransactionByHash', [transactionHash]]
    ])
  }
  fallback.responses.eth_getTransactionReceipt = null
  assert.equal(await recheckReport(edited, text), 'unavailable')
})

test('terminal receipts stop before a throwing transaction request', async t => {
  const { primary, fallback } = providers(t)
  Object.defineProperty(primary.responses, 'eth_getTransactionByHash', {
    get() { throw new Error('transaction unavailable') }
  })
  for (const [change, status] of [
    [{ status: '0x0' }, 'failed'], [{ transactionHash: id('other') }, 'mismatch'],
    [{ from: claim.recipient }, 'mismatch'], [{ to: null }, 'mismatch'], [{ to: sender }, 'mismatch']
  ]) {
    primary.responses.eth_getTransactionReceipt = { ...primary.receipt, ...change }
    assert.deepEqual(await checkRegistration(submission), { status })
    assert.equal(await recheckReport(original.report, text), 'invalid')
  }
  assert.ok(!primary.calls.some(([m]) => m === 'eth_getTransactionByHash'))
  assert.deepEqual(fallback.calls, [])
})

test('conflicting block identities stop both flows even if other fields are missing', async t => {
  const { primary, fallback } = providers(t)
  for (const block of [{ hash: id('other') }, { number: '0x13' },
    { hash: id('other'), number: '0x12', timestamp: '0x64' }]) {
    primary.responses.eth_getBlockByNumber = block
    assert.deepEqual(await checkRegistration(submission), { status: 'mismatch' })
    assert.equal(await recheckReport(original.report, text), 'invalid')
  }
  primary.tx.blockNumber = '0x13'
  delete primary.tx.blockHash
  assert.deepEqual(await checkRegistration(submission), { status: 'mismatch' })
  assert.deepEqual(fallback.calls, [])
})

test('incomplete block evidence without a conflict permits a full retry', async t => {
  const { primary, fallback } = providers(t)
  for (const block of [null, { hash: id('block') }, { number: '0x12' }]) {
    primary.responses.eth_getBlockByNumber = block
    fallback.calls.length = 0
    assert.equal(await recheckReport(original.report, text), 'verified')
    assert.equal(fallback.calls.at(-1)[1][1], '0x12')
  }
  delete primary.tx.blockHash
  assert.equal((await checkRegistration(submission)).status, 'confirmed')
})

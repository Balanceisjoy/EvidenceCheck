// Opt-in live integration. Run from the repository root with backend/.env.
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { server } from '../backend/src/server.js'
import { lookupDirect } from '../frontend/src/lookupDirect.js'
import { lookupTwoStep } from '../frontend/src/lookupTwoStep.js'
import { prepareExport } from '../frontend/src/reportExport.js'
import { importReport, compareDigest } from '../frontend/src/reportImport.js'

const eth = {
  type: 'direct', asset: 'ETH', amount: '0.1',
  hash: '0xb34bbd6f3b174394e2e3aee3e441270da85482a38c82ba6ed4f69364fa649c11',
  sender: '0x4e5bc1CD2C421ECfef65395b3237F90A97178c55',
  recipient: '0xd97107064B8c7520aaE6c6e6CA75bb2aa73B670D',
  start: '2026-06-10T00:00', end: '2026-06-11T00:00'
}
const token = {
  type: 'direct', asset: 'ERC-20', amount: '100',
  contract: '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48',
  hash: '0x7cf858b6350d6b9eae281dfb84da0f880f3671b4af36d06b4887055530dd67d5',
  sender: '0x68d56baEC4934775797599d435b5C2548D10C711',
  recipient: '0xFa7C7Aac05b98bbbF552e0086e63378Fe603ED0D',
  start: '2026-07-13T00:00', end: '2026-07-14T00:00'
}
const sequence = {
  ...eth, type: 'twoStep', intermediate: eth.recipient, end: '2026-07-02T00:00',
  recipient: '0x4e58c1183b91df3708FB5861ff3531dc128E6e11',
  secondHash: '0x3a09aada75133fccf8e5f2ec6419cab98d0aba9edbee6ea0f90e2b179ebe7703',
  secondAmount: '260'
}

const network = globalThis.fetch
const signal = new AbortController().signal
const cache = new Map()
server.listen(0, '127.0.0.1')
await once(server, 'listening')
const origin = 'http://127.0.0.1:' + server.address().port
// Resolve browser-relative API requests and reuse the first live TX1 response.
globalThis.fetch = async (url, options) => {
  if (typeof url !== 'string' || !url.startsWith('/api/')) return network(url, options)
  if (!cache.has(url)) {
    const response = await network(origin + url, options)
    if (response.ok) cache.set(url, response.clone())
    return response
  }
  return cache.get(url).clone()
}

function assertPublic(text) {
  const rpc = process.env.ETHEREUM_ARCHIVE_RPC_URL?.trim()
  const secrets = [process.env.ETHERSCAN_API_KEY?.trim(), rpc]
  if (rpc) secrets.push(new URL(rpc).pathname.split('/').pop())
  for (const secret of secrets) {
    if (secret) assert.ok(!text.includes(secret), 'Configured credential found')
  }
  assert.ok(!/https?:|apiKey|authorization|privateKey|rawResponse|"logs"/i.test(text))
}

async function check(id, claim, expected) {
  const lookup = claim.type === 'twoStep' ? lookupTwoStep : lookupDirect
  const result = await lookup(claim, signal)
  const { file, digest, verifiedAt } = prepareExport(result, signal)
  const text = await file.text()
  assertPublic(text)
  assert.ok(text === await file.text())
  const imported = await importReport(file)
  assert.deepEqual(imported.report.result, result)
  assert.equal(compareDigest(imported.digest, digest), 'Digest matches.')
  const reordered = Object.fromEntries(Object.entries(imported.report).reverse())
  const formatted = await importReport(new Blob(['\n', JSON.stringify(reordered), '\n']))
  assert.equal(formatted.digest, digest)
  const changed = structuredClone(imported.report)
  changed.result.claim.amount = '99'
  const modified = await importReport(new Blob([JSON.stringify(changed)]))
  assert.equal(compareDigest(modified.digest, digest), 'Digest mismatch.')
  console.log(id, result.outcome, file.size, 'bytes; public fields, repeat, import, reformat and change checks passed')
  assert.equal(result.outcome, expected)
  if (id === 'T02') {
    assert.equal(result.precision.verified, true)
    assert.equal(result.decimals, 6)
    assert.equal(result.event.amountBaseUnits, '100000000')
    console.log('Precision source:', result.precision.source)
  }
  if (id === 'T06') {
    assert.equal(result.fundContinuity.outcome, 'Insufficient evidence')
    console.log('T08 continuity:', result.fundContinuity.outcome)
  }
  if (id === 'T01') {
    await new Promise(resolve => setTimeout(resolve, 20))
    const rerun = await lookup(claim, signal)
    assert.deepEqual(rerun, result)
    const repeated = prepareExport(rerun, signal)
    assert.notEqual(repeated.verifiedAt, verifiedAt)
    assert.notEqual(repeated.digest, digest)
    console.log('Repeated TX1 evidence: identical findings, new timestamp and digest')
  }
}

try {
  for (const [id, claim, expected] of [
    ['T01', eth, 'Supports'], ['T02', token, 'Supports'], ['T06', sequence, 'Supports'],
    ['T03', { ...eth, amount: '5' }, 'Contradicts']
  ]) {
    try {
      await check(id, claim, expected)
    } catch (error) {
      // Avoid printing provider responses or configuration on failure.
      console.error(id, error.name, error.stack?.split('\n').find(line => line.includes('checkB08.mjs'))?.trim())
      process.exitCode = 1
    }
    await new Promise(resolve => setTimeout(resolve, 1200))
  }
} finally {
  globalThis.fetch = network
  server.close()
}

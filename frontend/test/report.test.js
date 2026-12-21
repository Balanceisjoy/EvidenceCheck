import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildReport } from '../src/report.js'
import { validateReport } from '../src/reportValidation.js'
import { canonicalizeReport } from '../src/reportCanonicalization.js'
import { hashReport } from '../src/reportHash.js'
import { prepareExport } from '../src/reportExport.js'
import { compareDigest, importReport } from '../src/reportImport.js'
import { keccak256, toUtf8Bytes } from 'ethers'
import { directResult } from '../src/directResult.js'
import { twoStepResult } from '../src/twoStepResult.js'
import { verifyDirectEth } from '../src/verifyDirectEth.js'
import { verifyDirectErc20 } from '../src/verifyDirectErc20.js'
import { verifyTwoStepEth } from '../src/verifyTwoStepEth.js'
import { contract, log } from './tx2Fixture.js'

const time = '2026-12-20T14:30:00.000Z'
const explorer = 'Etherscan API V2'
const archive = 'Alchemy Ethereum Archive RPC'
const eth = {
  type: 'direct', asset: 'ETH', amount: '0.100',
  sender: '0x' + '1'.repeat(40), recipient: '0x' + '2'.repeat(40),
  hash: '0x' + '3'.repeat(64), start: '2026-07-13T00:00', end: '2026-07-14T00:00'
}
const sequence = {
  ...eth, type: 'twoStep', intermediate: eth.recipient, recipient: '0x' + '4'.repeat(40),
  secondAmount: '260', secondHash: '0x' + '5'.repeat(64)
}
const token = {
  ...eth, asset: 'ERC-20', contract, hash: log.transactionHash, amount: '100',
  sender: '0x' + log.topics[1].slice(-40), recipient: '0x' + log.topics[2].slice(-40)
}

// Synthetic transactions and archive metadata, with the Appendix B TX2 log.
function evidence(hash, from, to, wei, index) {
  const position = { blockNumber: log.blockNumber, blockHash: log.blockHash, transactionIndex: index }
  return {
    transaction: { ...position, hash, from, to, value: '0x' + wei.toString(16), chainId: '0x1' },
    receipt: { ...position, transactionHash: hash, status: '0x1' },
    timestamp: '2026-07-13T11:40:47.000Z'
  }
}
const first = evidence(eth.hash, eth.sender, eth.recipient, 100000000000000000n, '0x1')
const second = evidence(sequence.secondHash, sequence.intermediate, sequence.recipient, 260000000000000000000n, '0x2')
const tx2 = evidence(token.hash, token.sender, contract, 0n, log.transactionIndex)
tx2.receipt.logs = [log]
tx2.token = {
  contract, blockHash: log.blockHash, source: archive, verified: true,
  decimals: 6, parentDecimals: 6, blockDecimals: 6, method: 'eth_call',
  stateReference: 'endOfBlock', chainId: '0x1', blockNumber: log.blockNumber,
  parentBlockNumber: '0x185750d', parentBlockHash: '0x' + 'd'.repeat(64)
}

function direct(claim, data) {
  const verify = claim.asset === 'ETH' ? verifyDirectEth : verifyDirectErc20
  return directResult(claim, data, verify(claim, data))
}

function paired(claim, last) {
  return twoStepResult(claim, first, last, verifyTwoStepEth(claim, first, last))
}

function check(result, outcome, sources) {
  const original = structuredClone(result)
  const report = buildReport(result, time)
  assert.equal(validateReport(report), true)
  assert.deepEqual(JSON.parse(canonicalizeReport(report)), report)
  assert.match(hashReport(report), /^0x[0-9a-f]{64}$/)
  assert.equal(report.result.outcome, outcome)
  assert.deepEqual(report, {
    schemaVersion: 1, verifiedAt: time, chain: { name: 'Ethereum Mainnet', chainId: 1 },
    sources, result: original
  })
  assert.deepEqual(JSON.parse(JSON.stringify(report)), report)
  assert.deepEqual(buildReport(result, time), report)
  assert.deepEqual(result, original)
  return report.result
}

for (const [outcome, amount] of [['Supports', null], ['Contradicts', '5']]) {
  test('direct ETH report: ' + outcome, () => {
    const claim = { ...eth, amount: amount ?? eth.amount }
    const result = check(direct(claim, first), outcome, [explorer])
    assert.equal(result.claim.amount, claim.amount)
    assert.equal(result.observations.amount.observed, '100000000000000000')
  })

  test('ERC-20 report: ' + outcome, () => {
    const claim = { ...token, amount: amount ?? token.amount }
    const result = check(direct(claim, tx2), outcome, [explorer, archive])
    assert.equal(result.event.amountBaseUnits, '100000000')
  })

  test('two-step report: ' + outcome, () => {
    const claim = { ...sequence, amount: amount ?? sequence.amount }
    const result = check(paired(claim, second), outcome, [explorer])
    assert.equal(result.second.observations.amount.observed, '260000000000000000000')
    assert.equal(result.fundContinuity.outcome, 'Insufficient evidence')
  })
}

test('canonical reports preserve amounts, array order and the original report', () => {
  const report = buildReport(paired(sequence, second), time)
  const original = structuredClone(report)
  const reverse = value => Object.fromEntries(Object.entries(value).reverse())
  const reordered = reverse(report)
  reordered.result = reverse(report.result)
  const json = canonicalizeReport(report)
  assert.equal(canonicalizeReport(reordered), json)
  assert.ok(json.includes('"amount":"0.100"'))
  assert.ok(json.includes('"observed":"260000000000000000000"'))
  assert.deepEqual(report, original)
  report.result.first.limitations.reverse()
  assert.notEqual(canonicalizeReport(report), json)
  report.result.first.limitations.push('invalid\ud800')
  assert.throws(() => canonicalizeReport(report), /surrogate/i)
})

// Independent Keccak-256 vectors: https://github.com/emn178/js-sha3#example-code
test('Ethers UTF-8 and Keccak-256 match empty, ASCII and multibyte vectors', () => {
  for (const [input, expected] of [
    ['', 'c5d2460186f7233c927e7db2dcc703c0e500b653ca82273b7bfad8045d85a470'],
    ['The quick brown fox jumps over the lazy dog', '4d741b6f1eb29cb2a9b9911c82f56fa8d73b04959d3d9d222895df6c0b28aa15'],
    ['\u4e2d\u6587', '70a2b6579047f0a977fcb5e9120a4e07067bea9abb6916fbc2d13ffb9a4e4eee']
  ]) {
    assert.equal(keccak256(toUtf8Bytes(input)), '0x' + expected)
  }
})

test('the digest covers the complete canonical UTF-8 report without modifying it', () => {
  const report = buildReport(direct(token, tx2), time)
  report.result.limitations.push('Gr\u00e4ns \u2192 \u4e2d\u6587')
  const original = structuredClone(report)
  const bytes = new TextEncoder().encode(canonicalizeReport(report))
  const digest = hashReport(report)
  assert.equal(digest, keccak256(bytes))
  assert.equal(hashReport(report), digest)
  const reverse = value => Object.fromEntries(Object.entries(value).reverse())
  const reordered = reverse(original)
  reordered.result = reverse(original.result)
  assert.equal(hashReport(reordered), digest)
  assert.deepEqual(report, original)
})

test('changing one report field at a time changes the sequence digest', () => {
  const report = buildReport(paired(sequence, second), time)
  const digest = hashReport(report)
  for (const change of [
    r => r.verifiedAt = '2026-12-20T14:30:00.001Z',
    r => r.result.claim.amount = '0.10',
    r => r.result.outcome = 'Contradicts',
    r => r.result.reasons[0].message = 'Changed explanation',
    r => r.result.first.outcome = 'Insufficient evidence',
    r => r.result.second.observations.amount.observed = '260000000000000000001',
    r => r.result.fundContinuity.reason = 'Changed limitation',
    r => r.result.second.reference.transactionIndex = '0x3'
  ]) {
    const changed = structuredClone(report)
    change(changed)
    assert.notEqual(hashReport(changed), digest, change.toString())
  }
})

test('invalid reports and embedded digests are rejected before hashing', () => {
  const report = buildReport(direct(eth, first), time)
  assert.throws(() => hashReport({ ...report, schemaVersion: 2 }), /Invalid report/)
  assert.throws(() => hashReport({ ...report, digest: hashReport(report) }), /Invalid report/)
  report.result.claim.amount = 0.1
  assert.throws(() => hashReport(report), /Invalid report/)
})

const referenceLimit = 'Only the submitted transaction references are assessed. EvidenceCheck does not search for other transactions.'

test('import preserves a version 1 report without the reference limitation', async () => {
  const report = buildReport(direct(eth, first), time)
  const originalDigest = hashReport(report)
  report.result.limitations = report.result.limitations.filter(text => text !== referenceLimit)
  const digest = hashReport(report)
  assert.notEqual(digest, originalDigest)
  const text = JSON.stringify(report)
  assert.deepEqual(await importReport(new Blob([text])), { report, digest, text })
})

test('local files preserve complete reports and separate digests for every type and outcome', async () => {
  const { signal } = new AbortController()
  for (const result of [
    direct(eth, first), direct({ ...eth, amount: '5' }, first), direct(eth, null),
    direct(token, tx2), direct({ ...token, amount: '5' }, tx2), direct(token, null),
    paired(sequence, second), paired({ ...sequence, secondAmount: '5' }, second), paired(sequence, null)
  ]) {
    const { file, digest, verifiedAt } = prepareExport(result, signal)
    assert.equal(file.type, 'application/json')
    assert.equal(file.name, 'evidencecheck-report-' + verifiedAt.replaceAll(':', '-') + '.json')
    const report = JSON.parse(await file.text())
    assert.ok(report.result.limitations.includes(referenceLimit))
    assert.deepEqual(await importReport(file), { report, digest, text: await file.text() })
    assert.deepEqual(report, buildReport(result, verifiedAt))
    assert.deepEqual(report.result, result)
    assert.equal(hashReport(report), digest)
    assert.equal(Object.hasOwn(report, 'digest'), false)
  }
})

test('the prepared file remains unchanged and excludes unrelated provider data', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse(time) })
  const result = direct(token, tx2)
  result.reference.rawResponse = { apiKey: 'synthetic secret' }
  result.precision.url = 'synthetic secret'
  const prepared = prepareExport(result, new AbortController().signal)
  const initial = await prepared.file.text()
  assert.equal(prepared.verifiedAt, time)
  assert.ok(!initial.includes('synthetic secret'))
  t.mock.timers.tick(60000)
  result.claim.amount = '9'
  const repeated = await prepared.file.text()
  assert.equal(repeated, initial)
  assert.equal(hashReport(JSON.parse(repeated)), prepared.digest)
})

test('cancelled and invalid results cannot produce an export', () => {
  const result = direct(eth, first)
  assert.throws(() => prepareExport(result, AbortSignal.abort()), { name: 'AbortError' })
  result.claim.amount = 0.1
  assert.throws(() => prepareExport(result, new AbortController().signal), /Invalid report/)
})

test('local comparison preserves reformatted content and detects a changed report offline', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', () => { throw new Error('Unexpected request') })
  const report = buildReport(paired(sequence, second), time)
  const digest = hashReport(report)
  const reversed = Object.fromEntries(Object.entries(report).reverse())
  const text = ' \n' + JSON.stringify(reversed, null, 4) + '\n'
  const imported = await importReport(new Blob([text]))
  assert.equal(imported.text, text)
  assert.deepEqual(imported.report, report)
  assert.equal(imported.digest, digest)
  assert.equal(compareDigest(imported.digest, ''), 'Digest calculated. No comparison made.')
  assert.equal(compareDigest(imported.digest, digest.toUpperCase()), 'Digest matches.')
  for (const bad of [digest + ' ', '0x123', '0x' + 'x'.repeat(64), digest.slice(2)]) {
    assert.match(compareDigest(imported.digest, bad), /^Invalid digest/)
  }
  report.result.claim.secondAmount = '261'
  const changed = await importReport(new Blob([JSON.stringify(report)]))
  assert.equal(compareDigest(changed.digest, digest), 'Digest mismatch.')
  assert.equal(fetch.mock.callCount(), 0)
})

test('duplicate keys are rejected per object before ordinary parsing, including escapes', async () => {
  for (const text of [
    '{"schemaVersion":2,"schemaVersion":1}',
    '{"result":{"claim":{"amount":"0","\\u0061mount":"1"}}}',
    '[{"a":1,"a":2}]', '{"\\ud83d\\ude00":1,"\ud83d\ude00":2}',
    '{"a\\\\b":1,"a\\u005cb":2}', '{"__proto__":1,"__proto__":2}'
  ]) await assert.rejects(importReport(new Blob([text])), /Duplicate JSON/)
  const text = JSON.stringify(buildReport(direct(eth, first), time))
  const duplicate = text.replace('"schemaVersion":1', '"schemaVersion":2,"schema\\u0056ersion":1')
  await assert.rejects(importReport(new Blob([duplicate])), /Duplicate JSON/)
})

test('malformed JSON, invalid encodings, unsupported versions and structural errors fail closed', async () => {
  for (const text of ['', '{', '{"a":1,}', '/*comment*/{}', '{}{}', '\ufeff{}', '{"a":"\\q"}']) {
    await assert.rejects(importReport(new Blob([text])), /Malformed JSON/)
  }
  await assert.rejects(importReport(new Blob([Uint8Array.of(0xc3, 0x28)])), /Invalid UTF-8/)
  await assert.rejects(importReport(new Blob(['{"schemaVersion":2}'])), /Unsupported report version/)
  await assert.rejects(importReport(new Blob(['{"schemaVersion":1}'])), /Invalid report structure/)
  const report = buildReport(direct(eth, first), time)
  report.result.limitations.push('\ud800')
  await assert.rejects(importReport(new Blob([JSON.stringify(report)])), /invalid Unicode/)
})

test('file size and container depth are bounded before report validation', async () => {
  const text = JSON.stringify(buildReport(direct(eth, first), time))
  const exact = text.padEnd(1024 * 1024)
  await importReport(new Blob([exact]))
  await assert.rejects(importReport(new Blob([exact, ' '])), /1 MiB/)
  for (const count of [32, 33, 10000]) {
    const nested = '['.repeat(count) + ']'.repeat(count)
    await assert.rejects(importReport(new Blob([nested])), count === 32 ? /Invalid report/ : /nesting/)
  }
})

test('R12 and R20: export and re-import exact large wei and detect a limitation-only edit', async () => {
  const wei = 10n ** 55n + 1n
  const claim = { ...eth, amount: '1' + '0'.repeat(37) + '.000000000000000001' }
  const data = evidence(eth.hash, eth.sender, eth.recipient, wei, '0x1')
  const result = direct(claim, data)
  assert.equal(result.outcome, 'Supports')
  const { file, digest } = prepareExport(result, new AbortController().signal)
  const imported = await importReport(file)
  assert.equal(imported.report.result.observations.amount.observed, wei.toString())
  assert.equal(imported.report.result.claim.amount, claim.amount)
  assert.equal(imported.digest, digest)
  imported.report.result.limitations[0] += ' Edited.'
  const edited = await importReport(new Blob([JSON.stringify(imported.report)]))
  assert.equal(compareDigest(edited.digest, digest), 'Digest mismatch.')
})

test('missing ETH evidence leaves no linked source', () => {
  const result = check(direct(eth, null), 'Insufficient evidence', [])
  assert.equal(result.reference, null)
})

test('missing second leg retains the first reference and unknown sequence observations', () => {
  const result = check(paired(sequence, null), 'Insufficient evidence', [explorer])
  assert.equal(result.second.reference, null)
  assert.equal(result.observations.transactionOrder.observed, null)
})

test('unverified token precision retains the failed lookup without attributing verified data', () => {
  const data = { ...tx2, token: { source: archive, verified: false, reason: 'Token precision differs between blocks.' } }
  const result = check(direct(token, data), 'Insufficient evidence', [explorer])
  assert.equal(result.precision.verified, false)
  assert.equal(result.precision.source, archive)
  assert.equal(result.decimals, null)
  assert.equal(result.observations.amount.claimed, null)
})

test('extra credentials and raw responses are excluded at nested levels', () => {
  for (const result of [direct(token, tx2), paired(sequence, second)]) {
    const expected = structuredClone(result)
    function addExtras(value) {
      if (!value || typeof value !== 'object') return
      for (const child of Object.values(value)) addExtras(child)
      if (!Array.isArray(value)) {
        value.apiKey = 'synthetic secret'
        value.rawResponse = { headers: 'private' }
      }
    }
    addExtras(result)
    assert.deepEqual(buildReport(result, time).result, expected)
  }
})

test('report edits cannot change the original sequence', () => {
  const result = paired(sequence, second)
  const original = structuredClone(result)
  const copy = buildReport(result, time).result
  copy.first.claim.amount = '9'
  copy.second.reasons[0].message = 'changed'
  copy.observations.transactionOrder.observed.first.blockNumber = '0x0'
  copy.limitations.push('changed')
  assert.deepEqual(result, original)
})

test('verification time is supplied explicitly, never generated by the builder', () => {
  const result = direct(eth, first)
  assert.throws(() => buildReport(result), TypeError)
  const later = '2026-12-20T16:00:00.000Z'
  assert.deepEqual(buildReport(result, later), { ...buildReport(result, time), verifiedAt: later })
})

function rejects(report, changes) {
  for (const change of changes) {
    const copy = structuredClone(report)
    change(copy)
    assert.equal(validateReport(copy), false, change.toString())
  }
}

test('version 1 requires the complete envelope and a known network and source format', () => {
  for (const invalid of [null, [], {}, 1, 'report']) assert.equal(validateReport(invalid), false)
  rejects(buildReport(direct(eth, first), time), [
    r => delete r.schemaVersion, r => r.schemaVersion = 2, r => r.schemaVersion = '1',
    r => delete r.verifiedAt, r => delete r.result, r => delete r.sources,
    r => r.sources = [null], r => r.sources = [explorer, explorer],
    r => r.sources = ['https://example.invalid'], r => r.chain.chainId = '1',
    r => r.chain.name = 'Sepolia', r => r.chain.extra = true, r => r.digest = 'extra'
  ])
})

test('builder and validator reject rollover dates and require explicit ISO UTC time', () => {
  const result = direct(eth, first)
  for (const value of ['2024-02-29T23:59:59Z', '2026-01-01T00:00:00.123456Z']) {
    const report = buildReport(result, value)
    assert.equal(validateReport(report), true)
    assert.equal(report.verifiedAt, value)
  }
  for (const value of [null, 0, '2026-02-29T00:00:00Z', '2026-04-31T12:30:00.001Z',
    '2026-13-01T00:00:00Z', '2026-01-01T24:00:00Z', '2026-01-01T00:00:00',
    '2026-01-01T00:00:00+02:00', 'December 20, 2026Z', time + ' ']) {
    assert.throws(() => buildReport(result, value), TypeError)
    assert.equal(validateReport({ ...buildReport(result, time), verifiedAt: value }), false)
  }
})

test('claim rules, checks, reasons, observations and references reject malformed fields', () => {
  rejects(buildReport(direct(eth, first), time), [
    r => r.result.claim.sender = [eth.sender], r => r.result.claim.hash = '0x123',
    r => r.result.claim.end = eth.start, r => r.result.claim.start = '2026-02-30T00:00',
    r => r.result.claim.contract = contract, r => r.result.claim.amount = 0.1,
    r => r.result.claim.amount = ' 0.1', r => r.result.outcome = 'Verified',
    r => r.result.reason = null, r => r.result.checks.amount = 1,
    r => delete r.result.checks.execution, r => r.result.reasons = [],
    r => r.result.reasons[0].scope = 'first', r => r.result.reasons[0].field = 'contract',
    r => r.result.limitations = [null], r => r.result.decimals = '18',
    r => r.result.observations.amount.observed = 0, r => r.result.observations.amount.claimed = null,
    r => r.result.observations.amount.observed = '1.0', r => delete r.result.observations.sender,
    r => r.result.observations.recipient.extra = 1, r => r.result.reference.blockHash = '0x1',
    r => r.result.reference.receiptStatus = true, r => r.result.reference.timestamp = '2026-02-29T00:00Z',
    r => r.result.reference.raw = {}, r => r.result.reference.transactionIndex = -1
  ])
})

test('historical precision and event fields follow the selected ERC-20 variant', () => {
  rejects(buildReport(direct(token, tx2), time), [
    r => delete r.result.precision, r => delete r.result.precision.limitation,
    r => r.result.precision.url = 'private', r => r.result.precision.parentDecimals = 256,
    r => r.result.precision.verified = false, r => r.result.precision.method = 1,
    r => r.result.precision.parentBlockHash = '0x1', r => r.result.decimals = null,
    r => r.result.event.amountBaseUnits = 100000000, r => r.result.event.logIndex = '12',
    r => delete r.result.event.contract, r => r.result.event.extra = true
  ])
  const noPrecision = { ...tx2, token: { verified: false, stateReference: 'endOfBlock' } }
  const report = buildReport(direct(token, noPrecision), time)
  assert.equal(validateReport(report), true)
  rejects(report, [
    r => r.result.decimals = 18, r => r.result.precision.decimals = 0,
    r => delete r.result.precision.reason, r => r.result.observations.amount.claimed = '0'
  ])
})

test('verified precision must agree at both block boundaries and with reported decimals', () => {
  rejects(buildReport(direct(token, tx2), time), [
    r => r.result.precision.parentDecimals = 5,
    r => r.result.precision.blockDecimals = 5,
    r => { r.result.precision.parentDecimals = 5; r.result.precision.blockDecimals = 5 }
  ])
})

test('missing token data, failed execution and verified precision without an event are valid', () => {
  for (const data of [null, { ...tx2, token: null },
    { ...tx2, receipt: { ...tx2.receipt, status: '0x0' } },
    { ...tx2, receipt: { ...tx2.receipt, logs: [] } }]) {
    assert.equal(validateReport(buildReport(direct(token, data), time)), true)
  }
})

test('sequence checks include both scoped legs, observations and the fund continuity limit', () => {
  rejects(buildReport(paired(sequence, second), time), [
    r => r.result.claim.secondHash = r.result.claim.hash, r => r.result.claim.secondAmount = 260,
    r => delete r.result.first, r => r.result.second.claim.asset = 'ERC-20',
    r => r.result.first.reasons[0].scope = 'second', r => delete r.result.reasons[0].scope,
    r => r.result.second.checks.contract = true, r => r.result.first.observations.amount.extra = 1,
    r => r.result.observations.transactionOrder.observed.first.extra = true,
    r => delete r.result.observations.linkedAddress.observed.secondSender,
    r => r.result.fundContinuity.outcome = 'Supports', r => delete r.result.fundContinuity.reason,
    r => r.result.fundContinuity.extra = 1
  ])
})

test('validation leaves exact strings unchanged and makes no factual judgement', () => {
  const report = buildReport(direct(eth, first), time)
  report.result.observations.amount.observed = '9999999999999999999999999999999999999'
  report.result.limitations.push('  Preserve whitespace  ')
  const before = structuredClone(report)
  assert.equal(validateReport(report), true)
  assert.deepEqual(report, before)
  report.result.claim.amount = '0.100 '
  assert.equal(validateReport(report), false)
  assert.equal(report.result.claim.amount, '0.100 ')
})

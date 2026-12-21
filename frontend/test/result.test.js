import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createServer } from 'vite'
import { fileURLToPath } from 'node:url'
import { directResult } from '../src/directResult.js'
import { prepareExport } from '../src/reportExport.js'
import { verifyDirectEth } from '../src/verifyDirectEth.js'
import { verifyDirectErc20 } from '../src/verifyDirectErc20.js'
import { twoStepResult } from '../src/twoStepResult.js'
import { verifyTwoStepEth } from '../src/verifyTwoStepEth.js'
import { contract, log } from './tx2Fixture.js'

// Render the application's JSX without a browser or external API requests.
async function renderer(t) {
  const vite = await createServer({
    root: fileURLToPath(new URL('../', import.meta.url)),
    server: { middlewareMode: true, hmr: false, watch: null }
  })
  t.after(() => vite.close())
  const { Result } = await vite.ssrLoadModule('/src/App.jsx')
  return (result, prepared) => renderToStaticMarkup(createElement(Result, { result, ...prepared }))
}

function assertReferenceLimitOnce(html) {
  const message = 'Only the submitted transaction references are assessed. EvidenceCheck does not search for other transactions.'
  assert.equal(html.split(message).length - 1, 1)
}

test('sequence results keep both legs and fund continuity separate', async t => {
  const render = await renderer(t)
  const checks = { sender: true, recipient: true, amount: true, execution: true, timeWindow: true }
  for (const [outcome, order, label] of [
    ['Supports', true, 'Match'],
    ['Contradicts', false, 'Mismatch'],
    ['Insufficient evidence', null, 'Unavailable']
  ]) {
    const result = {
      outcome,
      first: { outcome: 'Supports', checks },
      second: { outcome: 'Supports', checks },
      checks: { linkedAddress: order === null ? null : true, transactionOrder: order },
      fundContinuity: { outcome: 'Insufficient evidence', reason: 'Order cannot establish continuity.' }
    }
    const html = render(result)
    assert.ok(html.includes('Transaction sequence · ' + outcome))
    assert.match(html, /First transfer · A → B/)
    assert.match(html, /Second transfer · B → C/)
    assert.equal(html.match(/<dt>/g).length, 12)
    assert.ok(html.includes('<dt>First recipient = second sender</dt>'))
    assert.equal(html.match(/Transaction order<\/dt><dd[^>]*>([^<]+)/)?.[1], label)
    assert.match(html, /Fund continuity · Insufficient evidence/)
    assert.match(html, /Order cannot establish continuity./)
  }
})

test('B07 renders structured verification evidence', async t => {
  const render = await renderer(t)
  const claim = {
    type: 'direct', asset: 'ETH', hash: log.transactionHash,
    sender: '0x' + log.topics[1].slice(-40), recipient: '0x' + log.topics[2].slice(-40),
    amount: '0.1', start: '2026-07-13T00:00', end: '2026-07-14T00:00'
  }
  const position = { blockHash: log.blockHash, blockNumber: log.blockNumber, transactionIndex: log.transactionIndex }
  const transaction = {
    ...position, hash: claim.hash, chainId: '0x1', from: claim.sender, to: claim.recipient,
    value: '0x16345785d8a0001'
  }
  const receipt = { ...position, transactionHash: claim.hash, status: '0x1' }
  const evidence = { transaction, receipt, timestamp: '2026-07-13T11:40:47.000Z' }

  await t.test('one wei difference, reasons, full identifiers and copy controls', () => {
    const html = render(directResult(claim, evidence, verifyDirectEth(claim, evidence)))
    assertReferenceLimitOnce(html)
    for (const text of ['Claimed', 'Observed', '0.1 ETH', '0.100000000000000001 ETH',
      '100000000000000001', 'The amount differs from the claim.', claim.hash,
      '<code>' + claim.sender + '</code>', '<code>' + claim.recipient + '</code>',
      position.blockHash, 'type="button">Copy', 'Internal transfers are excluded.']) {
      assert.ok(html.includes(text), text)
    }
  })

  await t.test('missing evidence retains the claim without inventing block details', () => {
    const result = directResult(claim, null, verifyDirectEth(claim, null))
    const html = render(result)
    assert.doesNotMatch(html, /Export JSON report|Copy digest/)
    const prepared = prepareExport(result, new AbortController().signal)
    const exported = render(result, prepared)
    assert.ok(exported.includes(prepared.digest))
    assert.ok(exported.includes(prepared.verifiedAt))
    assert.match(exported, /type="button">Copy digest/)
    assert.match(exported, /type="button">Export JSON report/)
    assert.match(exported, /does not establish factual accuracy/)
    assert.match(html, /Insufficient evidence/)
    assert.match(html, /Verified block reference unavailable/)
    assert.ok(!html.includes(position.blockHash))
    assert.ok(html.includes(claim.hash))
  })

  await t.test('token units, exact event amount and archive boundaries', () => {
    const input = { ...claim, asset: 'ERC-20', amount: '100', contract }
    const token = {
      ...position, contract, verified: true, source: 'Alchemy Ethereum Archive RPC',
      stateReference: 'endOfBlock', method: 'eth_call', decimals: 6, parentDecimals: 6, blockDecimals: 6,
      parentBlockNumber: '0x185750d', parentBlockHash: '0x' + 'd'.repeat(64)
    }
    const data = { ...evidence, token, receipt: { ...receipt, logs: [log] } }
    const html = render(directResult(input, data, verifyDirectErc20(input, data)))
    assertReferenceLimitOnce(html)
    for (const text of ['100 tokens', '100000000', 'Exact base units', 'Selected Transfer log index: 18',
      token.source, token.parentBlockHash, 'Parent block 25523469', 'Transaction block 25523470',
      'Matching block-end values cannot exclude changes during transaction execution.']) {
      assert.ok(html.includes(text), text)
    }
    const missing = { ...data, token: null }
    const unavailable = render(directResult(input, missing, verifyDirectErc20(input, missing)))
    assert.ok(unavailable.includes('100 tokens'))
    assert.ok(!unavailable.includes('Exact base units'))
    assert.ok(unavailable.includes('Historical token precision unavailable.'))
  })

  await t.test('incorrect claimed B with a matching observed address link', () => {
    const input = { ...claim, type: 'twoStep', intermediate: contract, recipient: claim.sender,
      amount: '0.100000000000000001', secondAmount: '0.100000000000000001', secondHash: '0x' + '1'.repeat(64) }
    const second = {
      transaction: { ...transaction, from: claim.recipient, to: claim.sender, hash: input.secondHash, transactionIndex: '0x1' },
      receipt: { ...receipt, transactionHash: input.secondHash, transactionIndex: '0x1' },
      timestamp: evidence.timestamp
    }
    const decision = verifyTwoStepEth(input, evidence, second)
    const html = render(twoStepResult(input, evidence, second, decision))
    assertReferenceLimitOnce(html)
    assert.ok(html.includes('Transaction sequence · Contradicts'))
    assert.ok(html.includes('First recipient equals second sender'))
    assert.ok(html.includes('First recipient = second sender</dt><dd>Match'))
    assert.ok(html.includes('The recipient differs from the claim.'))
    assert.ok(html.includes('The sender differs from the claim.'))
    assert.ok(html.includes('Second: Block 25523470, index 1'))
    assert.ok(html.includes('Fund continuity · Insufficient evidence'))
  })
})

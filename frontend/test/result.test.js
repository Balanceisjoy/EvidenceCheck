import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createServer } from 'vite'
import { fileURLToPath } from 'node:url'

// Render the application's JSX without a browser or external API requests.
test('sequence results keep both legs and fund continuity separate', async t => {
  const vite = await createServer({
    root: fileURLToPath(new URL('../', import.meta.url)),
    server: { middlewareMode: true, hmr: false, watch: null }
  })
  t.after(() => vite.close())
  const { Result } = await vite.ssrLoadModule('/src/App.jsx')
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
    const html = renderToStaticMarkup(createElement(Result, { result }))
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

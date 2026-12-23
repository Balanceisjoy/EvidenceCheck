import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdirSync, mkdtempSync, writeFileSync, unlinkSync, rmdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, test } from 'node:test'
import { createReviewerServer, reviewerConfig } from '../src/reviewer.js'

const directory = mkdtempSync(join(tmpdir(), 'evidencecheck-review-'))
const files = {
  'index.html': '<script src="/assets/app-test.js"></script><link href="/assets/app-test.css">',
  'assets/app-test.js': '/* fixture */',
  'assets/app-test.css': 'body {}',
  'assets/unlisted.js': 'unlisted'
}
mkdirSync(join(directory, 'assets'))
for (const [name, content] of Object.entries(files)) writeFileSync(join(directory, name), content)
after(() => {
  for (const name of Object.keys(files)) unlinkSync(join(directory, name))
  rmdirSync(join(directory, 'assets'))
  rmdirSync(directory)
})

const env = {
  PORT: '10000', REVIEWER_USER: 'test', REVIEWER_PASSWORD: 'x'.repeat(24),
  ETHERSCAN_API_KEY: 'test-only', ETHEREUM_ARCHIVE_RPC_URL: 'https://eth-mainnet.g.alchemy.com/v2/test-only'
}
const authorization = 'Basic ' + Buffer.from(env.REVIEWER_USER + ':' + env.REVIEWER_PASSWORD).toString('base64')
const localFetch = globalThis.fetch
const hash = '0x' + 'a'.repeat(64)
const path = '/api/transactions/' + hash

async function setup(t, upstream = async () => Response.json({ result: null })) {
  let time = 0
  const server = createReviewerServer(reviewerConfig(env), directory, () => time)
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => server.close())
  const base = 'http://127.0.0.1:' + server.address().port
  t.mock.property(process, 'env', { ...env })
  const outbound = t.mock.method(globalThis, 'fetch', upstream)
  const get = (url, headers = { authorization }) => localFetch(base + url, { headers })
  return { get, outbound, advance(ms) { time += ms } }
}

test('reviewer startup validates the Render port, login and provider configuration', () => {
  const config = reviewerConfig(env)
  assert.equal(config.port, 10000)
  assert.equal(config.host, '0.0.0.0')
  for (const field of Object.keys(env)) {
    assert.throws(() => reviewerConfig({ ...env, [field]: undefined }), /Invalid reviewer/)
  }
  for (const override of [{ PORT: '0' }, { PORT: '65536' }, { REVIEWER_USER: 'a:b' },
    { REVIEWER_PASSWORD: 'short' }, { ETHERSCAN_API_KEY: ' ' },
    { ETHEREUM_ARCHIVE_RPC_URL: 'https://example.invalid/v2/test-only' },
    { ETHEREUM_ARCHIVE_RPC_URL: 'http://eth-mainnet.g.alchemy.com/v2/test-only' }]) {
    assert.throws(() => reviewerConfig({ ...env, ...override }), { message: 'Invalid reviewer service configuration.' })
  }
  assert.throws(() => createReviewerServer(config, join(directory, 'missing')), { code: 'ENOENT' })
})

test('authentication covers HTML, assets, health, API and unknown paths before routing', async t => {
  const { get, outbound } = await setup(t)
  for (const url of ['/', '/index.html', '/assets/app-test.js', '/assets/app-test.css', '/health', path, '/unknown']) {
    const res = await get(url, {})
    assert.equal(res.status, 401)
    assert.match(res.headers.get('www-authenticate'), /^Basic /)
    assert.equal(res.headers.get('cache-control'), 'no-store')
  }
  for (const invalid of ['Bearer bogus', 'Basic dGVzdDpiYWQ=']) {
    assert.equal((await get(path, { authorization: invalid })).status, 401)
  }
  assert.equal(outbound.mock.callCount(), 0)
})

test('authenticated service serves only build entries and shares the original API', async t => {
  const { get, outbound } = await setup(t)
  for (const [url, type] of [['/', 'text/html'], ['/assets/app-test.js', 'text/javascript'], ['/assets/app-test.css', 'text/css']]) {
    const res = await get(url)
    assert.equal(res.status, 200)
    assert.ok(res.headers.get('content-type').startsWith(type))
    assert.equal(await res.text(), files[url === '/' ? 'index.html' : url.slice(1)])
  }
  for (const url of ['/.env', '/backend/.env', '/assets/unlisted.js', '/assets/%2e%2e%2fserver.js', '/src/main.jsx']) {
    assert.equal((await get(url)).status, 404)
  }
  assert.deepEqual(await (await get('/health')).json(), { status: 'ok' })
  assert.equal((await get(path, { authorization, 'sec-fetch-site': 'cross-site' })).status, 403)
  assert.equal(outbound.mock.callCount(), 0)
  assert.equal((await get(path)).status, 404)
  assert.equal(outbound.mock.callCount(), 1)
  assert.equal(outbound.mock.calls[0].arguments[0].hostname, 'api.etherscan.io')
})

test('failed login budget blocks repeated guesses and recovers after a minute', async t => {
  const { get, advance, outbound } = await setup(t)
  for (let i = 0; i < 10; i++) assert.equal((await get('/', { authorization: 'Basic invalid' })).status, 401)
  assert.equal((await get(path)).status, 429)
  advance(60000)
  assert.equal((await get('/')).status, 200)
  assert.equal(outbound.mock.callCount(), 0)
})

test('only an ERC-20 lookup uses Alchemy after linked Etherscan evidence', async t => {
  const position = { blockNumber: '0x2', blockHash: '0x' + 'b'.repeat(64), transactionIndex: '0x0' }
  const block = { hash: position.blockHash, number: '0x2', transactions: [hash], timestamp: '0x1' }
  const contract = '0x' + '1'.repeat(40)
  const calls = []
  const { get, advance } = await setup(t, async (url, options) => {
    if (url.hostname === 'api.etherscan.io') {
      const action = url.searchParams.get('action')
      calls.push(action)
      return Response.json({ result: {
        eth_getTransactionByHash: { ...position, hash, chainId: '0x1' },
        eth_getTransactionReceipt: { ...position, transactionHash: hash, status: '0x1', logs: [] },
        eth_getBlockByNumber: block
      }[action] })
    }
    assert.equal(url.hostname, 'eth-mainnet.g.alchemy.com')
    const { id, method, params } = JSON.parse(options.body)
    calls.push(method)
    if (method === 'eth_call') assert.equal(params[1].requireCanonical, true)
    const result = ['0x1', { ...block, parentHash: '0x' + 'c'.repeat(64) }, '0x' + '6'.padStart(64, '0')]
    return Response.json({ jsonrpc: '2.0', id, result: result[Math.min(id, 3) - 1] })
  })
  const primary = ['eth_getTransactionByHash', 'eth_getTransactionReceipt', 'eth_getBlockByNumber']
  assert.equal((await get(path)).status, 200)
  assert.deepEqual(calls, primary)
  advance(1100)
  const evidence = await (await get(path + '?contract=' + contract)).json()
  assert.equal(evidence.token.decimals, 6)
  assert.ok(!JSON.stringify(evidence).includes('test-only'))
  assert.deepEqual(calls, [...primary, ...primary, 'eth_chainId', 'eth_getBlockByNumber', 'eth_call', 'eth_call'])
})

test('parallel requests and cooldown cannot be bypassed with forwarded addresses', async t => {
  const started = Promise.withResolvers()
  const finish = Promise.withResolvers()
  const { get, advance, outbound } = await setup(t, async () => {
    started.resolve()
    await finish.promise
    return Response.json({ result: null })
  })
  const first = get(path)
  await started.promise
  advance(2000)
  const concurrent = await get(path, { authorization, 'x-forwarded-for': '192.0.2.1' })
  finish.resolve()
  await first
  assert.equal(concurrent.status, 429)
  assert.equal((await get(path)).status, 429)
  advance(1100)
  assert.equal((await get(path)).status, 404)
  assert.equal(outbound.mock.callCount(), 2)
})

test('rolling minute and daily budgets cap provider work and allow static access', async t => {
  const { get, advance, outbound } = await setup(t)
  for (let batch = 0; batch < 10; batch++) {
    for (let i = 0; i < 10; i++) {
      assert.equal((await get(path)).status, 404)
      advance(1000)
    }
    const res = await get(path)
    assert.equal(res.status, 429)
    assert.ok(Number(res.headers.get('retry-after')) > 0)
    advance(50000)
  }
  assert.equal((await get(path)).status, 429)
  assert.equal((await get('/')).status, 200)
  assert.equal(outbound.mock.callCount(), 100)
  advance(86400000)
  assert.equal((await get(path)).status, 404)
})

import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { test } from 'node:test'
import { setImmediate as settle } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createServer } from 'vite'
import { connectWallet } from '../src/wallet.js'

const first = '0x' + '1'.repeat(40)
const second = '0x' + '2'.repeat(40)

function session(t, overrides = {}) {
  const methods = []
  const replies = { eth_requestAccounts: [first], eth_accounts: [first], eth_chainId: '0xaa36a7', ...overrides }
  const provider = new EventEmitter()
  provider.isMetaMask = true
  provider.request = async ({ method }) => {
    methods.push(method)
    const reply = replies[method]
    return typeof reply === 'function' ? reply() : reply
  }
  const states = []
  const dispose = connectWallet(provider, state => states.push(state))
  t.after(dispose)
  return { provider, methods, replies, states, dispose, latest: () => states.at(-1) }
}

test('initial page renders verification and import without a browser wallet', async t => {
  const vite = await createServer({
    root: fileURLToPath(new URL('../', import.meta.url)),
    server: { middlewareMode: true, hmr: false, watch: null }
  })
  t.after(() => vite.close())
  const { default: App } = await vite.ssrLoadModule('/src/App.jsx')
  const html = renderToStaticMarkup(createElement(App))
  assert.match(html, /Verify transfer.*<\/form>.*Import JSON report.*<button type="button">Connect wallet<\/button>/s)
  assert.doesNotMatch(html, /Waiting for MetaMask|Connected to Sepolia/)
})

test('missing or incompatible provider cannot request access', () => {
  for (const provider of [undefined, {}, { isMetaMask: true }]) {
    connectWallet(provider, state => assert.match(state.message, /not available/))
  }
})

test('explicit connection requests only access, accounts and chain ID', async t => {
  const s = session(t)
  assert.equal(s.latest().pending, true)
  await settle()
  assert.deepEqual(s.methods, ['eth_requestAccounts', 'eth_accounts', 'eth_chainId'])
  assert.deepEqual(s.latest(), { address: first, chainId: 11155111n, isSepolia: true })
})

test('rejection and provider errors clear listeners and hide raw errors', async t => {
  for (const code of [4001, -32002]) {
    const s = session(t, { eth_requestAccounts() { throw { code, message: 'raw' } } })
    await settle()
    assert.match(s.latest().message, code === 4001 ? /cancelled/ : /Could not connect/)
    assert.doesNotMatch(s.latest().message, /raw/)
    assert.deepEqual(s.methods, ['eth_requestAccounts'])
    assert.deepEqual(s.provider.eventNames(), [])
  }
})

test('network and account changes clear previous readiness and never prompt again', async t => {
  const s = session(t, { eth_chainId: '0x1' })
  await settle()
  assert.equal(s.latest().isSepolia, false)
  s.replies.eth_chainId = '0xaa36a7'
  s.provider.emit('chainChanged', '0xaa36a7')
  await settle()
  assert.equal(s.latest().isSepolia, true)
  s.replies.eth_accounts = [second]
  s.provider.emit('accountsChanged', [second])
  assert.equal(s.latest().address, undefined)
  await settle()
  assert.equal(s.latest().address, second)
  s.replies.eth_chainId = '0x7a69'
  s.provider.emit('chainChanged', '0x7a69')
  assert.ok(!s.latest().isSepolia)
  await settle()
  assert.equal(s.latest().isSepolia, false)
  assert.equal(s.methods.filter(m => m === 'eth_requestAccounts').length, 1)
})

test('late Sepolia response cannot overwrite a newer Mainnet selection', async t => {
  const delayed = Promise.withResolvers()
  const s = session(t, { eth_chainId: delayed.promise })
  await settle()
  s.replies.eth_chainId = '0x1'
  s.provider.emit('chainChanged', '0x1')
  await settle()
  delayed.resolve('0xaa36a7')
  await settle()
  assert.equal(s.latest().isSepolia, false)
})

test('disconnect or revoked access invalidates a pending prompt and removes listeners', async t => {
  for (const event of ['disconnect', 'accountsChanged']) {
    const delayed = Promise.withResolvers()
    const s = session(t, { eth_requestAccounts: delayed.promise })
    s.provider.emit(event, [])
    delayed.resolve([first])
    await settle()
    assert.deepEqual(s.latest(), { message: 'Wallet disconnected.' })
    assert.deepEqual(s.provider.eventNames(), [])
    assert.deepEqual(s.methods, ['eth_requestAccounts'])
  }
})

test('invalid wallet data or a failed chain read cannot leave a valid state', async t => {
  for (const reply of [{ eth_accounts: [] }, { eth_accounts: ['bad'] },
    { eth_chainId: '11155111' }, { eth_chainId() { throw new Error() } }]) {
    const s = session(t, reply)
    await settle()
    assert.ok(s.latest().message)
    assert.ok(!s.latest().isSepolia)
    assert.deepEqual(s.provider.eventNames(), [])
  }
})

test('cleanup ignores pending reads and leaves unrelated listeners intact', async t => {
  const delayed = Promise.withResolvers()
  const s = session(t, { eth_accounts: delayed.promise })
  await settle()
  const other = () => {}
  s.provider.on('disconnect', other)
  s.dispose()
  const count = s.states.length
  delayed.resolve([first])
  await settle()
  assert.equal(s.states.length, count)
  assert.deepEqual(s.provider.listeners('disconnect'), [other])
})

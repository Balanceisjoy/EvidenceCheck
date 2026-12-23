import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'
import { AbiCoder, id, ZeroAddress } from 'ethers'
import { createRegistration } from '../src/registry.js'
import { directResult } from '../src/directResult.js'
import { verifyDirectEth } from '../src/verifyDirectEth.js'
import { prepareExport } from '../src/reportExport.js'

const address = '0x' + '1'.repeat(40)
const contract = '0xD35C872A6Bd7D36065c36EE2b54e807561B0953C'
const claim = {
  type: 'direct', asset: 'ETH', amount: '0.100', sender: address,
  recipient: '0x' + '2'.repeat(40), hash: '0x' + '3'.repeat(64),
  start: '2026-07-13T00:00', end: '2026-07-14T00:00'
}

function setup() {
  const controller = new AbortController()
  const { signal } = controller
  const result = directResult(claim, null, verifyDirectEth(claim, null))
  const report = { ...prepareExport(result, signal), signal }
  const wallet = { address, isSepolia: true }
  const calls = []
  const replies = {
    eth_accounts: () => [address],
    eth_chainId: () => '0xaa36a7',
    eth_call: () => AbiCoder.defaultAbiCoder().encode(['bool', 'address', 'uint256'], [false, ZeroAddress, 0]),
    eth_sendTransaction: () => id('mock transaction')
  }
  const provider = { request(request) {
    calls.push(request)
    return replies[request.method]()
  } }
  const states = []
  const registration = createRegistration(state => states.push(state))
  const submit = (completed = report) => registration.submit(completed, wallet, provider, () => wallet.current !== false)
  return { report, controller, wallet, calls, replies, submit,
    message: () => states.at(-1)?.message,
    sends: () => calls.filter(c => c.method === 'eth_sendTransaction') }
}

test('App invalidates its completed export during registry lookup on edit or resubmission', async t => {
  const vite = await createServer({
    root: fileURLToPath(new URL('../', import.meta.url)),
    server: { middlewareMode: true, hmr: false, watch: null },
    // Keep App hook values across renders without a browser DOM.
    plugins: [{
      name: 'app-test-hooks',
      enforce: 'pre',
      transform(code, id) {
        if (id.endsWith('/App.jsx')) return code.replace("from 'react'", "from 'virtual:app-hooks'")
      },
      resolveId(id) { if (id === 'virtual:app-hooks') return id },
      load(id) {
        if (id === 'virtual:app-hooks') return `
          const hooks = []
          let index
          export function startRender() { index = 0 }
          export function useState(initial) {
            const slot = index++
            if (!(slot in hooks)) hooks[slot] = initial
            return [hooks[slot], value => { hooks[slot] = value }]
          }
          export function useRef(initial) { return hooks[index++] ??= { current: initial } }
        `
      }
    }]
  })
  t.after(() => vite.close())
  t.mock.method(globalThis, 'FormData', function () { return new Map(Object.entries(claim)) })
  t.mock.method(globalThis, 'fetch', async () => ({ status: 404 }))
  const { default: App } = await vite.ssrLoadModule('/src/App.jsx')
  const { startRender } = await vite.ssrLoadModule('virtual:app-hooks')
  function render() {
    startRender()
    const children = App().props.children
    return {
      form: children.find(child => child.type === 'form').props,
      report: children.find(child => Object.hasOwn(child.props, 'report')).props.report
    }
  }
  const event = { preventDefault() {}, currentTarget: {} }
  for (const action of ['onChange', 'onSubmit']) {
    await render().form.onSubmit(event)
    const { form, report } = render()
    assert.ok(report.file && !report.signal.aborted)
    const s = setup()
    const lookup = s.replies.eth_call
    const started = Promise.withResolvers()
    const response = Promise.withResolvers()
    s.replies.eth_call = () => { started.resolve(); return response.promise }
    const pending = s.submit(report)
    await started.promise
    const next = form[action](event)
    const invalidated = report.signal.aborted
    response.resolve(lookup())
    await Promise.all([pending, next])
    assert.equal(s.sends().length, 0, action)
    assert.equal(invalidated, true, action)
    const replacement = render().report
    if (action === 'onChange') assert.equal(replacement, null)
    else {
      assert.notEqual(replacement.signal, report.signal)
      assert.equal(replacement.signal.aborted, false)
    }
  }
})

test('only the current export digest is submitted once, without changing JSON or waiting for a receipt', async () => {
  const s = setup()
  const { file, digest } = s.report
  const original = await file.text()
  await Promise.all([s.submit(), s.submit()])
  await s.submit()
  assert.deepEqual(s.calls.map(c => c.method), [
    'eth_accounts', 'eth_chainId', 'eth_call', 'eth_accounts', 'eth_chainId', 'eth_sendTransaction'
  ])
  const calldata = method => id(method + '(bytes32)').slice(0, 10) + digest.slice(2)
  assert.deepEqual(s.calls[2].params, [{ to: contract, data: calldata('lookup') }, 'latest'])
  assert.deepEqual(s.sends()[0].params, [
    { from: address, to: contract, data: calldata('register'), chainId: '0xaa36a7' }
  ])
  assert.match(s.message(), /Transaction submitted/)
  assert.equal(s.report.digest, digest)
  assert.equal(await s.report.file.text(), original)
})

test('submission retains the original context when the report and wallet change during approval', async () => {
  const s = setup()
  const { digest, file } = s.report
  const original = await file.text()
  s.replies.eth_sendTransaction = () => {
    s.controller.abort()
    s.wallet.address = claim.recipient
    s.wallet.isSepolia = false
    return id('submitted')
  }
  const submission = await s.submit()
  assert.deepEqual(submission, { digest, sender: address, transactionHash: id('submitted') })
  assert.equal(await file.text(), original)
  assert.equal(s.report.digest, digest)
  assert.equal(s.sends().length, 1)
})

test('missing, expired or mismatched export never reaches the provider', async () => {
  for (const change of [s => s.controller.abort(), s => delete s.report.file,
    s => { s.report.digest = id('different') }, s => { s.wallet.isSepolia = false }]) {
    const s = setup()
    change(s)
    await s.submit()
    assert.equal(s.calls.length, 0)
  }
})

test('an existing registration stops before any wallet transaction', async () => {
  const s = setup()
  s.replies.eth_call = () => AbiCoder.defaultAbiCoder().encode(['bool', 'address', 'uint256'], [true, address, 42])
  await s.submit()
  await s.submit()
  assert.match(s.message(), /already registered/)
  assert.equal(s.sends().length, 0)
  assert.equal(s.calls.length, 3)
})

test('changes during lookup invalidate the report, provider, network or account', async () => {
  for (const change of [s => s.controller.abort(), s => { s.wallet.current = false },
    s => { s.replies.eth_chainId = () => '0x1' }, s => { s.replies.eth_accounts = () => [claim.recipient] }]) {
    const s = setup()
    const lookup = s.replies.eth_call
    s.replies.eth_call = () => { change(s); return lookup() }
    await s.submit()
    assert.equal(s.sends().length, 0)
    assert.match(s.message(), /changed/)
  }
})

test('wrong network, disconnected account or invalid lookup response fails closed', async () => {
  for (const override of [{ eth_chainId: () => '0x1' }, { eth_accounts: () => [] }, { eth_call: () => '0x' }]) {
    const s = setup()
    Object.assign(s.replies, override)
    await s.submit()
    assert.equal(s.sends().length, 0)
    assert.ok(s.message())
  }
})

test('a rejected prompt allows an explicit retry', async () => {
  const s = setup()
  s.replies.eth_sendTransaction = () => { throw { code: 4001 } }
  await s.submit()
  assert.match(s.message(), /cancelled/)
  assert.equal(s.sends().length, 1)
  await s.submit()
  assert.equal(s.sends().length, 2)
})

test('duplicate revert, unknown send failure and invalid transaction hash block retry', async () => {
  for (const reason of ['Digest already registered', 'raw provider error', null]) {
    const s = setup()
    s.replies.eth_sendTransaction = () => { if (reason) throw new Error(reason); return null }
    await s.submit()
    await s.submit()
    assert.equal(s.sends().length, 1)
    assert.match(s.message(), reason?.startsWith('Digest') ? /already registered/ : /status unknown/)
  }
})

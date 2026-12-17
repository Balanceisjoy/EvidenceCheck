import { test } from 'node:test'
import assert from 'node:assert/strict'
import { validateClaim } from '../src/validation.js'

const direct = {
  type: 'direct',
  asset: 'ETH',
  sender: '0x4e5bc1CD2C421ECfef65395b3237F90A97178c55',
  recipient: '0xd97107064B8c7520aaE6c6e6CA75bb2aa73B670D',
  hash: '0xb34bbd6f3b174394e2e3aee3e441270da85482a38c82ba6ed4f69364fa649c11',
  amount: '0.1',
  start: '2026-06-10T00:00',
  end: '2026-06-11T00:00'
}

const sequence = {
  ...direct,
  type: 'twoStep',
  intermediate: direct.recipient,
  recipient: direct.sender,
  secondHash: '0x3a09aada75133fccf8e5f2ec6419cab98d0aba9edbee6ea0f90e2b179ebe7703',
  secondAmount: '260',
  end: '2026-07-02T00:00'
}

test('accepts Appendix B direct ETH and two steps with A equal to C', () => {
  assert.deepEqual(validateClaim(direct), {})
  assert.deepEqual(validateClaim(sequence), {})
})

test('rejects unknown types and unsupported assets', () => {
  assert.ok(validateClaim({ ...direct, type: '' }).type)
  for (const asset of ['', 'BTC']) assert.ok(validateClaim({ ...direct, asset }).asset)
  assert.ok(validateClaim({ ...sequence, asset: 'ERC-20' }).asset)
})

test('only direct ERC-20 requires a 20-byte contract', () => {
  const token = { ...direct, asset: 'ERC-20', amount: '0.0000000000000000001' }
  assert.ok(validateClaim(token).contract)
  assert.ok(validateClaim({ ...token, contract: '0x1' }).contract)
  assert.deepEqual(validateClaim({ ...token, contract: '0x' + 'a'.repeat(40) }), {})
  assert.deepEqual(validateClaim({ ...direct, contract: 'invalid', secondAmount: '0' }), {})
})

test('requires every visible field', () => {
  for (const field of Object.keys(sequence)) {
    assert.ok(validateClaim({ ...sequence, [field]: '' })[field], field)
  }
})

test('checks address lengths, prefix and hexadecimal characters', () => {
  for (const sender of [direct.sender.slice(2), direct.sender + '0', '0x' + 'g'.repeat(40)]) {
    assert.ok(validateClaim({ ...direct, sender }).sender)
  }
})

test('requires two distinct 32-byte hashes regardless of letter case', () => {
  assert.ok(validateClaim({ ...direct, hash: direct.hash.slice(0, -1) }).hash)
  assert.ok(validateClaim({ ...sequence, secondHash: '0x' + 'z'.repeat(64) }).secondHash)
  const duplicate = '0x' + direct.hash.slice(2).toUpperCase()
  assert.match(validateClaim({ ...sequence, secondHash: duplicate }).secondHash, /different/)
})

test('accepts exact decimal text including one wei and values beyond safe integers', () => {
  for (const amount of ['0.000000000000000001', '9007199254740993.000000000000000001']) {
    assert.deepEqual(validateClaim({ ...direct, amount }), {})
  }
})

test('rejects malformed, zero, negative and overly precise ETH amounts on both legs', () => {
  for (const amount of ['0', '00.000', '-1', '1e3', '1,5', ' 1', '1.', '0.0000000000000000001']) {
    const errors = validateClaim({ ...sequence, amount, secondAmount: amount })
    assert.ok(errors.amount && errors.secondAmount, amount)
  }
})

test('rejects impossible dates and equal or reversed intervals', () => {
  for (const end of ['2026-02-29T12:00', '2026-06-10T24:00', direct.start, '2026-06-09T23:59']) {
    assert.ok(validateClaim({ ...direct, end }).end)
  }
  assert.ok(validateClaim({ ...direct, start: '2026-02-30T00:00' }).start)
})

test('accepts a one-second interval on leap day in UTC', () => {
  const start = '2028-02-29T23:59:59'
  assert.deepEqual(validateClaim({ ...direct, start, end: '2028-03-01T00:00' }), {})
})

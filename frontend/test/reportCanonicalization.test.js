import { test } from 'node:test'
import assert from 'node:assert/strict'
import { canonicalJson, canonicalizeReport } from '../src/reportCanonicalization.js'

// https://www.rfc-editor.org/rfc/rfc8785.html#section-3.2.2
test('RFC 8785 sections 3.2.2 and 3.2.3: primitives and sorted properties', () => {
  const input = {
    numbers: [333333333.33333329, 1E30, 4.50, 2e-3, 0.000000000000000000000000001],
    string: "\u20ac$\u000F\u000aA'\u0042\u0022\u005c\\\"\/",
    literals: [null, true, false]
  }
  const expected = '{"literals":[null,true,false],"numbers":[333333333.3333333,1e+30,4.5,0.002,1e-27],"string":"' +
    "\u20ac$\\u000f\\nA'B\\\"\\\\\\\\\\\"/" + '"}'
  assert.equal(canonicalJson(input), expected)
})

test('RFC 8785 section 3.2.3: unescaped UTF-16 property order', () => {
  const input = {
    '\u20ac': 'Euro Sign', '\r': 'Carriage Return', '\ufb33': 'Hebrew Letter Dalet With Dagesh',
    '1': 'One', '\ud83d\ude00': 'Emoji: Grinning Face', '\u0080': 'Control',
    '\u00f6': 'Latin Small Letter O With Diaeresis'
  }
  const order = ['\r', '1', '\u0080', '\u00f6', '\u20ac', '\ud83d\ude00', '\ufb33']
  const expected = order.map(key => JSON.stringify(key) + ':' + JSON.stringify(input[key]))
  assert.equal(canonicalJson(input), '{' + expected.join(',') + '}')
})

test('RFC 8785 Appendix B: number boundaries and negative zero', () => {
  assert.equal(canonicalJson([-0, Number.MIN_VALUE, Number.MAX_VALUE, 1e-6, 1e-7]),
    '[0,5e-324,1.7976931348623157e+308,0.000001,1e-7]')
})

test('nested property order is irrelevant, array order and Unicode spelling are preserved', () => {
  const a = { z: [{ b: 2, a: 1 }, null], a: 'e\u0301' }
  const b = { a: 'e\u0301', z: [{ a: 1, b: 2 }, null] }
  assert.equal(canonicalJson(a), canonicalJson(b))
  assert.notEqual(canonicalJson(a), canonicalJson({ ...a, z: [...a.z].reverse() }))
  assert.notEqual(canonicalJson(a), canonicalJson({ ...a, a: '\u00e9' }))
})

test('reject lone surrogates in both names and values', () => {
  for (const invalid of ['\ud800', '\udfff', 'x\udead!']) {
    assert.throws(() => canonicalJson({ [invalid]: true }), /surrogate/i)
    assert.throws(() => canonicalJson([{ text: invalid }]), /surrogate/i)
  }
})

test('unsupported values cannot be dropped or replaced with null', () => {
  const cycle = {}
  cycle.self = cycle
  for (const value of [undefined, Symbol(), () => {}, 1n, NaN, Infinity, -Infinity, new Date(),
    new Map(), new Set(), new Array(2), cycle, { [Symbol()]: 1 }, { toJSON: () => 1 },
    Object.assign([], { extra: 1 }), Object.defineProperty({}, 'hidden', { value: 1 })]) {
    assert.throws(() => canonicalJson(value), TypeError)
    assert.throws(() => canonicalJson({ value }), TypeError)
    assert.throws(() => canonicalJson([value]), TypeError)
  }
  assert.throws(() => canonicalizeReport({ schemaVersion: 2 }), /Invalid report/)
})

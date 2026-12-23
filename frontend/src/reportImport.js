import { visit } from 'jsonc-parser'
import { validateReport } from './reportValidation.js'
import { hashReport } from './reportHash.js'

// Inspect decoded property names before JSON.parse could overwrite duplicates.
export function parseStrictJson(text) {
  const stack = []
  function enter(keys) {
    if (stack.length >= 32) throw new Error('JSON exceeds 32 nesting levels.')
    stack.push(keys)
  }
  function malformed() {
    throw new Error('Malformed JSON.')
  }
  visit(text, {
    onObjectBegin: () => enter(new Set()),
    onArrayBegin: () => enter(null),
    onObjectEnd: () => stack.pop(),
    onArrayEnd: () => stack.pop(),
    onObjectProperty(name) {
      const keys = stack.at(-1)
      if (keys.has(name)) throw new Error('Duplicate JSON property name.')
      keys.add(name)
    },
    onLiteralValue(value, offset, length) {
      // Reports and references use only small integer tokens. Avoid rounding into a valid field.
      if (typeof value === 'number' && String(value) !== text.slice(offset, offset + length)) {
        throw new Error('Expected exact integer fields in the report.')
      }
    },
    onError: malformed
  }, { disallowComments: true, allowTrailingComma: false })
  try {
    return JSON.parse(text)
  } catch {
    malformed()
  }
}

export async function importReport(file) {
  if (file.size > 1024 * 1024) throw new Error('Report exceeds 1 MiB.')
  const bytes = await file.arrayBuffer()
  let text
  try {
    // Keep a leading BOM visible to the strict JSON parser.
    text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes)
  } catch {
    throw new Error('Invalid UTF-8.')
  }
  const report = parseStrictJson(text)
  if (report && Object.hasOwn(report, 'schemaVersion') && report.schemaVersion !== 1) {
    throw new Error('Unsupported report version.')
  }
  if (!validateReport(report)) throw new Error('Invalid report structure.')
  try {
    return { report, text, digest: hashReport(report) }
  } catch {
    throw new Error('Cannot calculate the report digest. Check the report for invalid Unicode.')
  }
}

export function compareDigest(digest, expected) {
  if (expected === '') return 'Digest calculated. No comparison made.'
  if (!/^0x[0-9a-f]{64}$/i.test(expected)) return 'Invalid digest. Enter 0x followed by 64 hexadecimal digits.'
  return expected.toLowerCase() === digest ? 'Digest matches.' : 'Digest mismatch.'
}

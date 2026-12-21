import canonicalize from 'canonicalize'
import { validateReport } from './reportValidation.js'

// Reject JavaScript values that a serializer could silently omit or convert.
// Duplicate keys must be rejected during import, before parsing loses them.
function requireJson(value, ancestors = new Set()) {
  if (value === null || typeof value === 'string' || typeof value === 'boolean' || Number.isFinite(value)) return
  if (typeof value !== 'object' || ancestors.has(value)) throw new TypeError('Expected acyclic JSON data')

  const array = Array.isArray(value)
  const prototype = Object.getPrototypeOf(value)
  if (array ? prototype !== Array.prototype : prototype !== Object.prototype && prototype !== null) {
    throw new TypeError('Expected a plain JSON object or array')
  }
  const keys = Reflect.ownKeys(value)
  if (array && keys.length !== value.length + 1) throw new TypeError('Expected a dense JSON array')

  ancestors.add(value)
  for (const [index, key] of keys.entries()) {
    if (array && key === 'length') continue
    const field = Object.getOwnPropertyDescriptor(value, key)
    if (typeof key !== 'string' || !field.enumerable || !Object.hasOwn(field, 'value') ||
        (array && key !== String(index))) {
      throw new TypeError('Expected ordinary JSON data properties')
    }
    requireJson(field.value, ancestors)
  }
  ancestors.delete(value)
}

export function canonicalJson(value) {
  requireJson(value)
  return canonicalize(value)
}

export function canonicalizeReport(report) {
  requireJson(report)
  if (!validateReport(report)) throw new TypeError('Invalid report')
  return canonicalize(report)
}

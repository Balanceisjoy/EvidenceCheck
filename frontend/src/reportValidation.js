import { isReportTime, validateClaim } from './validation.js'
import { isQuantity } from './directEvidence.js'

// Closed objects: optional fields may be absent, but must be valid when present.
function shape(required, optional = {}) {
  const rules = { ...required, ...optional }
  return value => value !== null && typeof value === 'object' && !Array.isArray(value) &&
    Object.keys(required).every(key => Object.hasOwn(value, key)) &&
    Object.keys(value).every(key => Object.hasOwn(rules, key) && rules[key](value[key]))
}

const oneOf = (...choices) => value => choices.includes(value)
const nullable = rule => value => value === null || rule(value)
const text = value => typeof value === 'string' && /\S/.test(value)
const matches = pattern => value => typeof value === 'string' && pattern.test(value)
const address = matches(/^0x[0-9a-f]{40}$/i)
const hash = matches(/^0x[0-9a-f]{64}$/i)
const hex = matches(/^0x[0-9a-f]{1,64}$/i)
const units = matches(/^\d+$/)
const decimals = value => Number.isInteger(value) && value >= 0 && value <= 255
const boolean = oneOf(true, false)
const outcome = oneOf('Supports', 'Contradicts', 'Insufficient evidence')
const archive = ['Alchemy Ethereum Archive RPC', 'Ethereum Archive RPC', 'Appendix B TX2']
const source = oneOf('Etherscan API V2', ...archive)

function claim(type, asset) {
  const fields = {
    type: oneOf(type), asset: oneOf(asset), sender: text, recipient: text,
    hash: text, amount: text, start: text, end: text
  }
  if (type === 'twoStep') Object.assign(fields, { intermediate: text, secondHash: text, secondAmount: text })
  if (asset === 'ERC-20') fields.contract = text
  const validShape = shape(fields)
  return value => validShape(value) && Object.keys(validateClaim(value)).length === 0
}

const position = { blockNumber: hex, transactionIndex: hex }
const identifiers = { ...position, transactionHash: hash, blockHash: hash }
const reference = shape({
  ...identifiers, source: oneOf('Etherscan API V2'), chainId: matches(/^0x0{0,63}1$/i),
  timestamp: isReportTime, receiptStatus: oneOf('0x0', '0x1')
})
const event = shape({
  ...identifiers, kind: oneOf('transfer'), contract: address, sender: address,
  recipient: address, amountBaseUnits: units, logIndex: isQuantity
})

const precisionSource = oneOf(...archive, 'Unspecified source')
const unavailable = shape({
  source: precisionSource, verified: oneOf(false), decimals: oneOf(null), reason: text
}, { limitation: text })
const verified = shape({
  source: precisionSource, verified: oneOf(true), decimals, parentDecimals: decimals,
  blockDecimals: decimals, contract: address, blockHash: hash
}, {
  method: oneOf('eth_call'), chainId: oneOf('0x1'), blockNumber: hex,
  parentBlockNumber: hex, parentBlockHash: hash,
  stateReference: oneOf('endOfBlock'), limitation: text
})

function precision(value) {
  if (unavailable(value)) return true
  return verified(value) &&
    value.parentDecimals === value.blockDecimals && value.blockDecimals === value.decimals &&
    (value.stateReference === undefined) === (value.limitation === undefined) &&
    (value.parentBlockHash === undefined || value.parentBlockNumber !== undefined) &&
    (value.parentBlockNumber === undefined || value.blockNumber !== undefined)
}

const comparison = (claimed, observed = claimed) => shape({ claimed, observed: nullable(observed) })
const transfer = {
  sender: comparison(address), recipient: comparison(address),
  execution: comparison(boolean), timeWindow: comparison(text, isReportTime)
}
const sequence = {
  linkedAddress: comparison(text, shape({ firstRecipient: address, secondSender: address })),
  transactionOrder: comparison(text, shape({ first: shape(position), second: shape(position) }))
}

function assessment(comparisons, scope) {
  const names = Object.keys(comparisons)
  const checks = Object.fromEntries(names.map(name => [name, nullable(boolean)]))
  const reason = { code: text, message: text }
  if (scope) reason.scope = oneOf(scope)
  const validReason = shape(reason, { field: oneOf(...names) })
  return {
    outcome, checks: shape(checks), observations: shape(comparisons),
    reasons: list => Array.isArray(list) && list.length > 0 && list.every(validReason),
    limitations: list => Array.isArray(list) && list.length > 0 && list.every(text)
  }
}

function eth(scope) {
  return shape({
    claim: claim('direct', 'ETH'), ...assessment({ ...transfer, amount: comparison(units) }, scope),
    reference: nullable(reference), decimals: oneOf(18)
  }, { reason: text })
}

const directEth = eth()
const token = shape({
  claim: claim('direct', 'ERC-20'),
  ...assessment({ ...transfer, contract: comparison(address), amount: comparison(nullable(units), units) }),
  reference: nullable(reference), decimals: nullable(decimals), precision: nullable(precision)
}, { event, reason: text })
const twoStep = shape({
  claim: claim('twoStep', 'ETH'), ...assessment(sequence, 'sequence'),
  first: eth('first'), second: eth('second'),
  fundContinuity: shape({ outcome: oneOf('Insufficient evidence'), reason: text })
}, { reason: text })

function result(value) {
  if (value?.claim?.type === 'twoStep') return twoStep(value)
  if (value?.claim?.asset !== 'ERC-20') return directEth(value)
  if (!token(value)) return false
  // Only a verified precision supplies decimals and a claimed base-unit amount.
  const known = value.precision?.verified === true
  return value.decimals === (known ? value.precision.decimals : null) &&
    (value.observations.amount.claimed !== null) === known &&
    (value.event === undefined || known)
}

const versionOne = shape({
  schemaVersion: oneOf(1), verifiedAt: isReportTime,
  chain: shape({ name: oneOf('Ethereum Mainnet'), chainId: oneOf(1) }),
  sources: list => Array.isArray(list) && list.every(source) && new Set(list).size === list.length,
  result
})

// This checks the structure of an existing JSON value, not the truth of its findings.
export function validateReport(report) {
  return versionOne(report)
}

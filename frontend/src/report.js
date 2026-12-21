import { submittedClaim } from './verificationResult.js'
import { isReportTime } from './validation.js'

// Only copy named scalar fields. Nested public structures are built separately.
function fields(record, names) {
  if (record == null) return record
  const copy = {}
  for (const name of names) {
    const value = record[name]
    if (value === undefined) continue
    if (value !== null && typeof value !== 'string' && typeof value !== 'boolean' &&
        !Number.isSafeInteger(value)) throw new TypeError('Expected a public scalar field')
    copy[name] = value
  }
  return copy
}

function assessment(result, names) {
  const observations = {}
  for (const name of names) {
    const observation = result.observations[name]
    if (name === 'linkedAddress') {
      observations[name] = {
        claimed: observation.claimed,
        observed: fields(observation.observed, ['firstRecipient', 'secondSender'])
      }
    } else if (name === 'transactionOrder') {
      const position = ['blockNumber', 'transactionIndex']
      const { claimed, observed } = observation
      observations[name] = {
        claimed,
        observed: observed && {
          first: fields(observed.first, position),
          second: fields(observed.second, position)
        }
      }
    } else {
      observations[name] = fields(observation, ['claimed', 'observed'])
    }
  }
  return {
    claim: submittedClaim(result.claim),
    ...fields(result, ['outcome', 'reason']),
    checks: fields(result.checks, names),
    observations,
    reasons: result.reasons.map(reason => fields(reason, ['scope', 'code', 'field', 'message'])),
    limitations: [...result.limitations]
  }
}

const identifiers = ['transactionHash', 'blockNumber', 'blockHash', 'transactionIndex']

function direct(result) {
  const names = ['sender', 'recipient', 'amount', 'execution', 'timeWindow']
  if (result.claim.asset === 'ERC-20') names.push('contract')
  const copy = assessment(result, names)
  copy.decimals = result.decimals
  copy.reference = fields(result.reference, [...identifiers, 'source', 'chainId', 'timestamp', 'receiptStatus'])
  if (result.claim.asset === 'ERC-20') {
    copy.precision = fields(result.precision, [
      'source', 'verified', 'decimals', 'reason', 'limitation', 'contract', 'blockHash',
      'parentDecimals', 'blockDecimals', 'stateReference', 'method', 'chainId',
      'blockNumber', 'parentBlockNumber', 'parentBlockHash'
    ])
    if (result.event) {
      copy.event = fields(result.event, [
        ...identifiers, 'kind', 'contract', 'sender', 'recipient', 'amountBaseUnits', 'logIndex'
      ])
    }
  }
  return copy
}

// Accept completed B07 results and the UTC time recorded by the caller.
export function buildReport(verification, verifiedAt) {
  if (!isReportTime(verifiedAt)) {
    throw new TypeError('Expected a UTC verification timestamp')
  }
  const sequence = verification.claim.type === 'twoStep'
  const result = sequence ? {
    ...assessment(verification, ['linkedAddress', 'transactionOrder']),
    first: direct(verification.first),
    second: direct(verification.second),
    fundContinuity: fields(verification.fundContinuity, ['outcome', 'reason'])
  } : direct(verification)

  // An unsuccessful precision lookup is documented only in result.precision.
  const sources = new Set()
  for (const leg of sequence ? [result.first, result.second] : [result]) {
    if (leg.reference) sources.add(leg.reference.source)
    if (leg.precision?.verified && leg.precision.source !== 'Unspecified source') {
      sources.add(leg.precision.source)
    }
  }
  return {
    schemaVersion: 1,
    verifiedAt,
    chain: { name: 'Ethereum Mainnet', chainId: 1 },
    sources: [...sources],
    result
  }
}

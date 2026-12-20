import { sameNumber, toBaseUnits, usableEvidence } from './directEvidence.js'
import { utcTime } from './validation.js'
import { buildVerificationResult, submittedClaim } from './verificationResult.js'
import { knownDecimals } from './verifyDirectErc20.js'

const blockLimit = 'Matching block-end values cannot exclude changes during transaction execution.'
const precisionReasons = [
  'Archive RPC is not configured.',
  'Invalid Mainnet transaction reference.',
  'Archive RPC did not confirm Ethereum Mainnet.',
  'Archive block or transaction reference could not be confirmed.',
  'Token precision unavailable at one or both block boundaries.',
  'Token precision differs between blocks.'
]

// Keep the public archive fields used by the UI. Never copy a provider response wholesale.
function publicPrecision(token, contract, tx) {
  if (!token) return null
  const { source, decimals, parentDecimals, blockDecimals } = token
  const verified = tx !== null && knownDecimals(token, contract, tx.blockHash)
  // Only known public source labels, never endpoint URLs or provider errors.
  const publicSource = ['Alchemy Ethereum Archive RPC', 'Ethereum Archive RPC', 'Appendix B TX2'].includes(source)
    ? source : 'Unspecified source'
  if (!verified) {
    const reason = token.verified === false && precisionReasons.includes(token.reason)
      ? token.reason : 'Historical precision unavailable.'
    const unavailable = { source: publicSource, verified: false, decimals: null, reason }
    if (token.stateReference === 'endOfBlock') unavailable.limitation = blockLimit
    return unavailable
  }
  const precision = { source: publicSource, verified, contract: token.contract, blockHash: token.blockHash,
    decimals, parentDecimals, blockDecimals }
  if (token.stateReference === 'endOfBlock') {
    precision.stateReference = 'endOfBlock'
    precision.limitation = blockLimit
  }
  if (token.method === 'eth_call') precision.method = token.method
  if (token.chainId === '0x1') precision.chainId = token.chainId
  if (sameNumber(token.blockNumber, tx.blockNumber)) {
    precision.blockNumber = token.blockNumber
    const parent = '0x' + (BigInt(tx.blockNumber) - 1n).toString(16)
    if (sameNumber(token.parentBlockNumber, parent)) {
      precision.parentBlockNumber = token.parentBlockNumber
      if (typeof token.parentBlockHash === 'string' && /^0x[0-9a-f]{64}$/i.test(token.parentBlockHash)) {
        precision.parentBlockHash = token.parentBlockHash
      }
    }
  }
  return precision
}

export function directResult(claim, evidence, verification) {
  const token = claim.asset === 'ERC-20'
  const { transaction, receipt, timestamp } = evidence ?? {}
  // An unavailable token event can still have a linked transaction and block.
  const linked = verification.checks.execution !== null ||
    (token && usableEvidence(claim.hash, transaction, receipt, timestamp))
  const tx = linked ? transaction : null
  const event = verification.event
  const precision = token && verification.checks.execution !== false
    ? publicPrecision(evidence?.token, claim.contract, tx) : null
  const decimals = token ? precision?.decimals ?? null : 18
  const start = new Date(utcTime(claim.start)).toISOString()
  const end = new Date(utcTime(claim.end)).toISOString()
  const comparisons = {
    contract: { claimed: claim.contract, observed: event?.contract },
    sender: { claimed: claim.sender, observed: token ? event?.sender : tx?.from },
    recipient: { claimed: claim.recipient, observed: token ? event?.recipient : tx?.to },
    amount: {
      claimed: decimals === null ? null : toBaseUnits(claim.amount, decimals),
      observed: token ? event?.amountBaseUnits : tx && BigInt(tx.value)
    },
    execution: { claimed: true, observed: verification.checks.execution },
    timeWindow: { claimed: '[' + start + ', ' + end + ')', observed: tx && timestamp }
  }
  const limitations = [
    'Provider records do not independently establish finality or address ownership.',
    token ? 'Only one Transfer event from the specified contract is assessed. Events are not summed.'
      : 'Only the top-level ETH transfer is assessed. Internal transfers are excluded.'
  ]
  if (token) limitations.push(blockLimit)
  if (!token && verification.checks.execution === false) {
    limitations.push('The transaction value is the attempted amount. Execution failed.')
  }
  if (!token && tx && tx.to === null) limitations.push('Contract creation has no direct recipient address.')

  const result = buildVerificationResult(verification, comparisons, limitations)
  // Preserve the existing UI's field order and optional explanation.
  result.checks = { ...verification.checks }
  if (verification.reason) result.reason = verification.reason
  result.claim = submittedClaim(claim)
  result.decimals = decimals
  result.reference = tx && {
    source: 'Etherscan API V2', chainId: tx.chainId, transactionHash: tx.hash,
    blockNumber: tx.blockNumber, blockHash: tx.blockHash, transactionIndex: tx.transactionIndex,
    timestamp, receiptStatus: receipt.status
  }
  if (token) result.precision = precision
  // The decoder already selects only public Transfer fields and identifiers.
  if (event) result.event = event
  return result
}

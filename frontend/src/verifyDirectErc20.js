import { validateClaim } from './validation.js'
import { decodeTransferLogs } from './erc20Transfer.js'
import { inTimeWindow, isQuantity, sameHex, sameNumber, toBaseUnits, usableEvidence } from './directEvidence.js'

function insufficient(reason) {
  return {
    outcome: 'Insufficient evidence', reason,
    checks: { contract: null, sender: null, recipient: null, amount: null, execution: null, timeWindow: null }
  }
}

// Check the whole receipt, including events excluded by the decoder.
function linkedLogs(receipt) {
  const indices = new Set()
  for (const log of receipt.logs) {
    if (!sameHex(log.transactionHash, receipt.transactionHash) ||
        !sameHex(log.blockHash, receipt.blockHash) ||
        !sameNumber(log.blockNumber, receipt.blockNumber) ||
        !sameNumber(log.transactionIndex, receipt.transactionIndex) ||
        !isQuantity(log.logIndex) || (log.removed !== undefined && log.removed !== false)) return false

    const index = BigInt(log.logIndex)
    if (indices.has(index)) return false
    indices.add(index)
  }
  return true
}

// The evidence provider must establish precision for this contract at this block.
function knownDecimals(token, contract, blockHash) {
  return token?.verified === true && typeof token.source === 'string' && token.source.trim() !== '' &&
    sameHex(token.contract, contract) && sameHex(token.blockHash, blockHash) &&
    Number.isInteger(token.decimals) && token.decimals >= 0 && token.decimals <= 255
}

function selectTransfer(transfers, claim, amount) {
  if (transfers.length === 1) return transfers[0]
  const parties = transfers.filter(event =>
    sameHex(event.sender, claim.sender) && sameHex(event.recipient, claim.recipient))
  if (parties.length === 1) return parties[0]
  const exact = parties.filter(event => BigInt(event.amountBaseUnits) === amount)
  return exact.length === 1 ? exact[0] : null
}

export function verifyDirectErc20(claim, evidence) {
  if (claim?.type !== 'direct' || claim.asset !== 'ERC-20' || Object.keys(validateClaim(claim)).length) {
    throw new TypeError('Expected a valid direct ERC-20 claim')
  }

  const { transaction, receipt, timestamp, token } = evidence ?? {}
  if (!usableEvidence(claim.hash, transaction, receipt, timestamp)) {
    return insufficient('Missing or inconsistent transaction evidence.')
  }
  const timeWindow = inTimeWindow(claim, timestamp)
  if (receipt.status === '0x0') {
    // Reverted transactions cannot retain event logs.
    if (receipt.logs != null && (!Array.isArray(receipt.logs) || receipt.logs.length)) {
      return insufficient('Logs conflict with failed execution.')
    }
    return {
      outcome: 'Contradicts', reason: 'Transaction execution failed.',
      checks: { contract: null, sender: null, recipient: null, amount: null, execution: false, timeWindow }
    }
  }

  // Validate precision as soon as it is established, even if no event matches.
  const amount = knownDecimals(token, claim.contract, receipt.blockHash)
    ? toBaseUnits(claim.amount, token.decimals) : null
  const decoded = decodeTransferLogs(receipt.logs, claim.contract)
  if (decoded.status !== 'complete') return insufficient('Missing or malformed logs.')
  if (!linkedLogs(receipt)) return insufficient('Inconsistent or duplicate log identifiers.')
  const transfers = decoded.entries.filter(entry => entry.kind === 'transfer')
  if (!transfers.length) return insufficient('No Transfer event from the specified contract.')
  if (amount === null) {
    return insufficient('Token decimals are unverified for this contract and block.')
  }

  const event = selectTransfer(transfers, claim, amount)
  if (!event) return insufficient('No unique Transfer event could be identified.')

  const checks = {
    contract: sameHex(event.contract, claim.contract),
    sender: sameHex(event.sender, claim.sender),
    recipient: sameHex(event.recipient, claim.recipient),
    amount: BigInt(event.amountBaseUnits) === amount,
    execution: true,
    timeWindow
  }
  const outcome = Object.values(checks).every(Boolean) ? 'Supports' : 'Contradicts'
  return { outcome, checks, event }
}

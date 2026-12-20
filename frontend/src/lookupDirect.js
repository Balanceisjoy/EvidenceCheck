import { fetchEvidence } from './fetchEvidence.js'
import { directResult } from './directResult.js'
import { verifyDirectEth } from './verifyDirectEth.js'
import { verifyDirectErc20 } from './verifyDirectErc20.js'

// Called only after local form validation.
export async function lookupDirect(claim, signal) {
  const token = claim.asset === 'ERC-20'
  const evidence = await fetchEvidence(claim.hash, signal, token ? claim.contract : undefined)
  signal.throwIfAborted()
  if (!token) return directResult(claim, evidence, verifyDirectEth(claim, evidence))

  let verification
  try {
    verification = verifyDirectErc20(claim, evidence)
  } catch (error) {
    if (!(error instanceof RangeError)) throw error
    return { amountError: 'This token allows up to ' + evidence.token.decimals + ' decimal places. Enter an exact amount.' }
  }
  return directResult(claim, evidence, verification)
}

import { verifyDirectEth } from './verifyDirectEth.js'
import { verifyDirectErc20 } from './verifyDirectErc20.js'

// Called only after local form validation.
export async function lookupDirect(claim, signal) {
  const token = claim.asset === 'ERC-20'
  const query = token ? '?contract=' + encodeURIComponent(claim.contract) : ''
  const response = await fetch('/api/transactions/' + claim.hash + query, { signal })
  if (!response.ok && response.status !== 404) throw new Error('Lookup failed')
  const evidence = response.status === 404 ? null : await response.json()
  signal.throwIfAborted()
  if (!token) return verifyDirectEth(claim, evidence)

  const precision = evidence?.token
  try {
    return { ...verifyDirectErc20(claim, evidence), precision }
  } catch (error) {
    if (!(error instanceof RangeError)) throw error
    return { amountError: 'This token allows up to ' + precision.decimals + ' decimal places. Enter an exact amount.' }
  }
}

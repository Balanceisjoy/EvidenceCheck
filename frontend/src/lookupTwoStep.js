import { fetchEvidence } from './fetchEvidence.js'
import { validateClaim } from './validation.js'
import { verifyTwoStepEth } from './verifyTwoStepEth.js'
import { twoStepResult } from './twoStepResult.js'

// A mined transaction uses three Etherscan calls. Space the next group out.
function waitForNextLookup(signal) {
  signal.throwIfAborted()
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', cancel)
      resolve()
    }, 1100)
    function cancel() {
      clearTimeout(timer)
      reject(signal.reason)
    }
    signal.addEventListener('abort', cancel, { once: true })
  })
}

export async function lookupTwoStep(claim, signal) {
  if (claim?.type !== 'twoStep' || claim.asset !== 'ETH' || Object.keys(validateClaim(claim)).length) {
    throw new TypeError('Expected a valid two-step ETH claim')
  }

  const first = await fetchEvidence(claim.hash, signal)
  await waitForNextLookup(signal)
  const second = await fetchEvidence(claim.secondHash, signal)
  signal.throwIfAborted()
  const verification = verifyTwoStepEth(claim, first, second)
  return twoStepResult(claim, first, second, verification)
}

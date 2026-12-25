import { useEffect, useState } from 'react'
import { checkRegistration } from './confirmation.js'
import { Identifier } from './Result.jsx'

const messages = {
  checking: 'Checking Sepolia…',
  pending: 'Transaction pending on Sepolia.',
  failed: 'Transaction failed on Sepolia.',
  unavailable: 'Could not verify the transaction right now. Check again later.',
  mismatch: 'Transaction or registry details do not match a direct registration. Delegated calls are unsupported. Check wallet activity before retrying.',
  confirmed: 'Registration confirmed on Sepolia.'
}

export function RegistrationStatus({ submission }) {
  const [result, setResult] = useState({ status: 'checking' })
  useEffect(() => {
    if (result.status !== 'checking') return
    let active = true
    checkRegistration(submission).then(next => {
      if (active) setResult(next)
    })
    return () => { active = false }
  }, [submission, result.status])

  return (
    <div className="references">
      <h3>Sepolia submission</h3>
      <p>PublicNode checks the registration first. If evidence is unavailable, dRPC repeats the check.</p>
      <p>Original digest</p>
      <code>{submission.digest}</code>
      <p>Submitting account</p>
      <code>{submission.sender}</code>
      <p>Transaction hash · Save before closing or reloading this page.</p>
      <Identifier value={submission.transactionHash} />
      <div role="status">{messages[result.status]}</div>
      {['pending', 'unavailable', 'mismatch'].includes(result.status) &&
        <button type="button" onClick={() => setResult({ status: 'checking' })}>Check status</button>}
      {result.reference && <>
        <p>Save this reference separately from the original JSON report before leaving this page.</p>
        <Identifier value={JSON.stringify(result.reference)} label="Copy registration reference" />
      </>}
    </div>
  )
}

import { useEffect, useRef, useState } from 'react'
import { connectWallet } from './wallet.js'
import { createRegistration } from './registry.js'
import { RegistrationStatus } from './RegistrationStatus.jsx'

export function WalletConnection({ report }) {
  const [wallet, setWallet] = useState({})
  const [status, setStatus] = useState({})
  const [submissions, setSubmissions] = useState([])
  const [registration] = useState(() => createRegistration(setStatus))
  const active = useRef(null)
  const dispose = useRef(null)
  useEffect(() => () => {
    active.current = null
    dispose.current?.()
  }, [])

  function connect() {
    dispose.current?.()
    const provider = window.ethereum
    dispose.current = connectWallet(provider, state => {
      active.current = { state, provider }
      setWallet(state)
    })
  }

  async function register() {
    const provider = window.ethereum
    const submission = await registration.submit(report, wallet, provider, () =>
      active.current?.state === wallet && active.current.provider === provider && window.ethereum === provider)
    if (submission) setSubmissions(previous => [submission, ...previous])
  }

  const blocked = registration.blocked.get(report?.digest)

  return (
    <section className="import wallet">
      <h2>Sepolia wallet (optional)</h2>
      <p>Verification, export and import work without a wallet.</p>
      {!wallet.address && (
        <button type="button" disabled={wallet.pending} onClick={connect}>
          Connect wallet
        </button>
      )}
      <div role="status">
        {wallet.address ? (
          <>
            <code>{wallet.address}</code>
            <p className={wallet.isSepolia ? undefined : 'mismatch'}>
              {wallet.isSepolia
                ? 'Connected to Sepolia (11155111).'
                : `Connected to chain ${wallet.chainId}. Switch to Sepolia (11155111) in MetaMask.`}
            </p>
          </>
        ) : wallet.message}
      </div>
      {report?.file && <>
        <h3>Current report digest</h3>
        <code>{report.digest}</code>
        <p>Only the digest is submitted. Your address will be public and Sepolia gas fees apply.</p>
        <p>Only direct calls to EvidenceRegistry can be confirmed. Reject delegated requests such as Redeem Delegation.</p>
        <button type="button" onClick={register} disabled={!wallet.isSepolia || status.busy || Boolean(blocked)}>
          Register digest
        </button>
      </>}
      <div role="status">{blocked ?? (status.digest === report?.digest ? status.message :
        status.busy && 'The report changed. Reject any open request for the previous digest in MetaMask.')}</div>
      {submissions.map(submission =>
        <RegistrationStatus key={submission.digest} submission={submission} />)}
    </section>
  )
}

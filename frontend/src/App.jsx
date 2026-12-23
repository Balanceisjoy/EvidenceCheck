import { useRef, useState } from 'react'
import { validateClaim } from './validation.js'
import { lookupDirect } from './lookupDirect.js'
import { lookupTwoStep } from './lookupTwoStep.js'
import { Result } from './Result.jsx'
import { prepareExport } from './reportExport.js'
import { ReportImport } from './ReportImport.jsx'
import { WalletConnection } from './WalletConnection.jsx'
import './App.css'

export { Result }

function Field({ name, label, errors, ...props }) {
  const error = errors[name]
  return (
    <div>
      <label htmlFor={name}>{label}</label>
      <input id={name} name={name} required aria-invalid={Boolean(error)}
        aria-describedby={error ? name + '-error' : undefined} {...props} />
      {error && <small id={name + '-error'}>{error}</small>}
    </div>
  )
}

export default function App() {
  const [type, setType] = useState('direct')
  const [asset, setAsset] = useState('ETH')
  const [errors, setErrors] = useState(null)
  const [completed, setCompleted] = useState(null)
  const [loading, setLoading] = useState(false)
  const [failure, setFailure] = useState(null)
  // The verification and its completed export share one lifetime.
  const activeVerification = useRef(null)
  const twoStep = type === 'twoStep'
  const token = !twoStep && asset === 'ERC-20'

  const lookupHint = token
    ? 'Only the transaction hash and token contract address are sent for lookup.'
    : 'Only the transaction hash is sent for lookup.'

  function resetFeedback() {
    activeVerification.current?.abort()
    activeVerification.current = null
    setLoading(false)
    setFailure(null)
    setCompleted(null)
    setErrors(null)
  }

  async function handleSubmit(event) {
    event.preventDefault()
    resetFeedback()
    const form = event.currentTarget
    const values = Object.fromEntries(new FormData(form))
    if (twoStep) values.asset = 'ETH'
    const issues = validateClaim(values)
    setErrors(issues)
    const first = Object.keys(issues)[0]
    if (first) {
      form.elements.namedItem(first)?.focus()
      return
    }
    const controller = new AbortController()
    activeVerification.current = controller
    setLoading(true)
    try {
      const lookup = twoStep ? lookupTwoStep : lookupDirect
      const outcome = await lookup(values, controller.signal)
      if (controller.signal.aborted) return
      if (outcome.amountError) {
        setErrors({ amount: outcome.amountError })
        form.elements.namedItem('amount').focus()
      } else {
        try {
          setCompleted({ ...prepareExport(outcome, controller.signal), signal: controller.signal })
        } catch {
          setCompleted({ result: outcome })
          setFailure('The report could not be prepared. Export is unavailable.')
        }
      }
    } catch {
      if (!controller.signal.aborted) setFailure('Could not retrieve transaction data. Check the backend connection and try again.')
    } finally {
      if (activeVerification.current === controller) setLoading(false)
    }
  }

  const fields = { errors: errors ?? {} }
  const amount = { ...fields, inputMode: 'decimal', placeholder: '0.1' }
  const time = { ...fields, type: 'datetime-local', step: '1' }

  return (
    <main>
      <header>
        <h1>EvidenceCheck</h1>
        <span>Ethereum Mainnet</span>
      </header>
      <form noValidate onSubmit={handleSubmit} onChange={resetFeedback}>
        <h2>Transfer claim</h2>
        <p>All fields are required. {twoStep ? 'Only the two transaction hashes are sent for lookup.' : lookupHint}</p>
        {twoStep && <p>Transfer order alone cannot establish that the same funds continued from A through B to C.</p>}
        <section>
          <div className="pair">
            <div>
              <label htmlFor="type">Claim type</label>
              <select id="type" name="type" value={type} onChange={event => setType(event.target.value)}>
                <option value="direct">Direct transfer</option>
                <option value="twoStep">Two-step ETH transfer</option>
              </select>
            </div>
            {!twoStep && <div>
              <label htmlFor="asset">Asset</label>
              <select id="asset" name="asset" value={asset} onChange={event => setAsset(event.target.value)}>
                <option>ETH</option>
                <option>ERC-20</option>
              </select>
            </div>}
          </div>
          {token && <Field {...fields} name="contract" label="Token contract address" placeholder="0x…" />}
        </section>
        <section>
          <h3>Addresses</h3>
          <Field {...fields} name="sender" label={twoStep ? 'Sender (A)' : 'Sender'} placeholder="0x…" />
          {twoStep && <Field {...fields} name="intermediate" label="Intermediate address (B)" placeholder="0x…" />}
          <Field {...fields} name="recipient" label={twoStep ? 'Recipient (C)' : 'Recipient'} placeholder="0x…" />
        </section>
        <section>
          <h3>{twoStep ? 'First transfer · A → B' : 'Transaction'}</h3>
          <Field {...fields} name="hash" label="Transaction hash" placeholder="0x…" />
          <Field {...amount} key={token ? 'token' : 'eth'} name="amount" label={token ? 'Amount in tokens' : 'Amount in ETH'} />
        </section>
        {twoStep && <section>
          <h3>Second transfer · B → C</h3>
          <Field {...fields} name="secondHash" label="Second transaction hash" placeholder="0x…" />
          <Field {...amount} name="secondAmount" label="Second amount in ETH" />
        </section>}
        <section>
          <h3>Time window · UTC</h3>
          <div className="pair">
            <Field {...time} name="start" label="Start (inclusive)" />
            <Field {...time} name="end" label="End (exclusive)" />
          </div>
        </section>
        <button type="submit" disabled={loading}>
          {loading ? 'Verifying…' : twoStep ? 'Verify sequence' : 'Verify transfer'}
        </button>
        <div role="status">
          {errors && Object.keys(errors).length > 0 && 'Correct the highlighted fields and try again.'}
          {loading && 'Retrieving Ethereum Mainnet data…'}
          {failure}
          {completed && <Result {...completed} />}
        </div>
      </form>
      <ReportImport />
      <WalletConnection report={completed} />
    </main>
  )
}

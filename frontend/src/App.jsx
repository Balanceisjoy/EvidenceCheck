import { useRef, useState } from 'react'
import { validateClaim } from './validation.js'
import { verifyDirectEth } from './verifyDirectEth.js'
import './App.css'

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

const labels = {
  sender: 'Sender',
  recipient: 'Recipient',
  amount: 'ETH amount',
  execution: 'Successful execution',
  timeWindow: 'UTC time window'
}

function Result({ result }) {
  return (
    <section className="result">
      <h3>{result.outcome}</h3>
      {result.outcome === 'Insufficient evidence' &&
        <p>Data is pending, unavailable or inconsistent. Try again later.</p>}
      <dl>
        {Object.entries(result.checks).map(([field, match]) => (
          <div key={field}>
            <dt>{labels[field]}</dt>
            <dd className={match === false ? 'mismatch' : undefined}>
              {match === null ? 'Unavailable' : match ? 'Match' : 'Mismatch'}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

export default function App() {
  const [type, setType] = useState('direct')
  const [asset, setAsset] = useState('ETH')
  const [errors, setErrors] = useState(null)
  const [result, setResult] = useState(null)
  const [loading, setLoading] = useState(false)
  const [failed, setFailed] = useState(false)
  const pending = useRef(null)
  const twoStep = type === 'twoStep'
  const token = !twoStep && asset === 'ERC-20'

  const directEth = !twoStep && !token

  function resetFeedback() {
    pending.current?.abort()
    pending.current = null
    setLoading(false)
    setFailed(false)
    setResult(null)
    setErrors(null)
  }

  async function handleSubmit(event) {
    event.preventDefault()
    resetFeedback()
    const values = Object.fromEntries(new FormData(event.currentTarget))
    if (twoStep) values.asset = 'ETH'
    const issues = validateClaim(values)
    setErrors(issues)
    const first = Object.keys(issues)[0]
    if (first) {
      event.currentTarget.elements.namedItem(first)?.focus()
      return
    }
    if (!directEth) return

    const controller = new AbortController()
    pending.current = controller
    setLoading(true)
    try {
      const response = await fetch('/api/transactions/' + values.hash, { signal: controller.signal })
      if (!response.ok && response.status !== 404) throw new Error('Lookup failed')
      const evidence = response.status === 404 ? null : await response.json()
      if (!controller.signal.aborted) setResult(verifyDirectEth(values, evidence))
    } catch {
      if (!controller.signal.aborted) setFailed(true)
    } finally {
      if (pending.current === controller) {
        pending.current = null
        setLoading(false)
      }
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
        <p>All fields are required. {directEth
          ? 'Only the transaction hash is sent for lookup.'
          : 'Only input validation is available for this transfer type.'}</p>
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
          {loading ? 'Verifying…' : directEth ? 'Verify transfer' : 'Validate inputs'}
        </button>
        <div role="status">
          {errors && Object.keys(errors).length > 0 && 'Correct the highlighted fields and try again.'}
          {errors && !directEth && Object.keys(errors).length === 0 && 'Inputs are valid. The transfer has not been verified.'}
          {loading && 'Retrieving Ethereum Mainnet data…'}
          {failed && 'Could not retrieve transaction data. Check the backend connection and try again.'}
          {result && <Result result={result} />}
        </div>
      </form>
    </main>
  )
}

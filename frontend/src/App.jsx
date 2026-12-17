import { useState } from 'react'
import { validateClaim } from './validation.js'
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

export default function App() {
  const [type, setType] = useState('direct')
  const [asset, setAsset] = useState('ETH')
  const [errors, setErrors] = useState(null)
  const twoStep = type === 'twoStep'
  const token = !twoStep && asset === 'ERC-20'

  function handleSubmit(event) {
    event.preventDefault()
    const values = Object.fromEntries(new FormData(event.currentTarget))
    if (twoStep) values.asset = 'ETH'
    const issues = validateClaim(values)
    setErrors(issues)
    const first = Object.keys(issues)[0]
    if (first) event.currentTarget.elements.namedItem(first)?.focus()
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
      <form noValidate onSubmit={handleSubmit} onChange={() => setErrors(null)}>
        <h2>Transfer claim</h2>
        <p>All fields are required. Input checks run locally.</p>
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
        <button type="submit">Validate inputs</button>
        <div role="status">
          {errors && (Object.keys(errors).length
            ? 'Correct the highlighted fields and validate again.'
            : 'Inputs are valid. The transfer has not been verified.')}
        </div>
      </form>
    </main>
  )
}

import { useState } from 'react'
import { downloadReport } from './reportExport.js'

const labels = {
  contract: 'Token contract',
  sender: 'Sender',
  recipient: 'Recipient',
  amount: 'ETH amount',
  execution: 'Successful execution',
  timeWindow: 'UTC time window',
  linkedAddress: 'First recipient = second sender',
  transactionOrder: 'Transaction order'
}

export function Identifier({ value, label = 'Copy' }) {
  const [status, setStatus] = useState(label)
  async function copy() {
    try {
      await navigator.clipboard.writeText(value)
      setStatus('Copied')
    } catch {
      setStatus('Select and copy manually')
    }
  }
  return (
    <span className="identifier">
      <code>{value}</code>
      <button type="button" onClick={copy} onBlur={() => setStatus(label)}>{status}</button>
    </span>
  )
}

// Insert a decimal point without converting exact base units to floating point.
function units(value, decimals) {
  if (!decimals) return value
  const digits = value.padStart(decimals + 1, '0')
  const fraction = digits.slice(-decimals).replace(/0+$/, '')
  return digits.slice(0, -decimals) + (fraction ? '.' + fraction : '')
}

function position({ blockNumber, transactionIndex }) {
  return 'Block ' + BigInt(blockNumber) + ', index ' + BigInt(transactionIndex)
}

function Value({ field, value, result, claimed }) {
  if (field === 'amount') {
    const eth = result.claim.asset === 'ETH'
    const unit = eth ? ' ETH' : ' tokens'
    if (value == null) return claimed ? result.claim.amount + unit : 'Unavailable'
    return <>
      {units(value, result.decimals)}{unit}
      <details>
        <summary>Exact {eth ? 'wei' : 'base units'}</summary>
        <code>{value}</code>
      </details>
    </>
  }
  if (value == null) return 'Unavailable'
  if (field === 'execution') return value ? 'Successful' : 'Failed'
  if (field === 'linkedAddress' && !claimed) {
    return <>First recipient <Identifier value={value.firstRecipient} />
      Second sender <Identifier value={value.secondSender} /></>
  }
  if (field === 'transactionOrder' && !claimed) {
    return <>First: {position(value.first)}<br />Second: {position(value.second)}</>
  }
  if (field === 'timeWindow' && claimed) {
    return <>From {result.claim.start} UTC (inclusive)<br />To {result.claim.end} UTC (exclusive)</>
  }
  if (['sender', 'recipient', 'contract'].includes(field)) return <Identifier value={value} />
  return value
}

function Checks({ result }) {
  const token = 'contract' in result.checks
  return (
    <dl>
      {Object.entries(result.checks).map(([field, match]) => {
        const values = result.observations?.[field]
        return (
          <div className="check" key={field}>
            <dt>{token && field === 'amount' ? 'Token amount' : labels[field]}</dt>
            <dd className={match === false ? 'mismatch' : undefined}>
              {match === null ? 'Unavailable' : match ? 'Match' : 'Mismatch'}
            </dd>
            {values && <dd className="comparison">
              <div><strong>Claimed</strong><Value field={field} value={values.claimed} result={result} claimed /></div>
              <div><strong>Observed</strong><Value field={field} value={values.observed} result={result} /></div>
            </dd>}
          </div>
        )
      })}
    </dl>
  )
}

function Precision({ data }) {
  if (!data) return <p>Historical token precision unavailable.</p>
  return (
    <div>
      <h4>Historical token decimals</h4>
      <p>Source: {data.source}</p>
      {!data.verified ? <p>{data.reason}</p> : <>
        <p>Verified precision: {data.decimals} decimals</p>
        {data.method && <p>Method: {data.method}</p>}
        {data.stateReference === 'endOfBlock' && <p>State at the end of each block</p>}
        {data.parentBlockNumber && <p>Parent block {String(BigInt(data.parentBlockNumber))} · {data.parentDecimals} decimals</p>}
        {data.parentBlockHash && <Identifier value={data.parentBlockHash} />}
        {data.blockNumber && <p>Transaction block {String(BigInt(data.blockNumber))} · {data.blockDecimals} decimals</p>}
        <Identifier value={data.blockHash} />
      </>}
      {data.limitation && <p>{data.limitation}</p>}
    </div>
  )
}

function Reasons({ result }) {
  return result.reasons?.map(reason => <p key={reason.code}>{reason.message}</p>)
}

function Transfer({ result }) {
  const { claim, reference, event } = result
  return <>
    <Reasons result={result} />
    <Checks result={result} />
    {claim && <details className="references">
      <summary>Transaction references</summary>
      <p>Submitted hash</p>
      <Identifier value={claim.hash} />
      {reference ? <>
        <p>{reference.source} · Ethereum Mainnet · {position(reference)}</p>
        <p>Block time: {reference.timestamp}</p>
        <p>Block hash</p>
        <Identifier value={reference.blockHash} />
        {event && <p>Selected Transfer log index: {String(BigInt(event.logIndex))}</p>}
      </> : <p>Verified block reference unavailable.</p>}
    </details>}
    {'contract' in result.checks && <Precision data={result.precision} />}
  </>
}

export function Result({ result, verifiedAt, digest, file }) {
  const sequence = Boolean(result.fundContinuity)
  const parts = sequence ? [result, result.first, result.second] : [result]
  const limits = parts.flatMap(part => part.limitations ?? [])
  const separate = [result.fundContinuity?.reason, result.precision?.limitation]
  const notes = [...new Set(limits)].filter(text => !separate.includes(text))
  return (
    <section className="result">
      <h3>{sequence && 'Transaction sequence · '}{result.outcome}</h3>
      {sequence ? <>
        <Reasons result={result} />
        <div className="leg">
          <h4>First transfer · A → B · {result.first.outcome}</h4>
          <Transfer result={result.first} />
        </div>
        <div className="leg">
          <h4>Second transfer · B → C · {result.second.outcome}</h4>
          <Transfer result={result.second} />
        </div>
        <div>
          <h4>Sequence checks</h4>
          <Checks result={result} />
        </div>
        <div className="continuity">
          <h3>Fund continuity · {result.fundContinuity.outcome}</h3>
          <p>{result.fundContinuity.reason}</p>
        </div>
      </> : <Transfer result={result} />}
      <div>
        <h4>Evidence limitations</h4>
        {notes.map(note => <p key={note}>{note}</p>)}
      </div>
      {file && <div className="references">
        <h4>Report digest · Keccak-256</h4>
        <Identifier value={digest} label="Copy digest" />
        <p>Verified at <time dateTime={verifiedAt}>{verifiedAt}</time></p>
        <p>Save the digest separately to check the file’s integrity later. A digest does not establish factual accuracy.</p>
        <button type="button" onClick={() => downloadReport(file)}>Export JSON report</button>
      </div>}
    </section>
  )
}

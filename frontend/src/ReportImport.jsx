import { useRef, useState } from 'react'
import { compareDigest, importReport } from './reportImport.js'
import { ReportRecheck } from './ReportRecheck.jsx'

export function ReportImport() {
  const latest = useRef(0)
  const [imported, setImported] = useState(null)
  const [message, setMessage] = useState('')
  const [expected, setExpected] = useState('')

  async function selectFile(event) {
    const file = event.target.files[0]
    const request = ++latest.current
    setImported(null)
    setExpected('')
    setMessage(file ? 'Reading local report…' : '')
    if (!file) return
    try {
      const data = await importReport(file)
      if (request !== latest.current) return
      setImported({ ...data, request })
      setMessage('')
    } catch (error) {
      if (request === latest.current) setMessage(error.message)
    }
  }

  const comparison = imported && compareDigest(imported.digest, expected)
  return (
    <section className="import">
      <h2>Import JSON report</h2>
      <p>The file stays on this device. Import and local digest comparison work offline.</p>
      <div>
        <label htmlFor="report-file">Local JSON file · up to 1 MiB</label>
        <input id="report-file" type="file" accept=".json,application/json" onChange={selectFile} />
      </div>
      {message && <p role="status">{message}</p>}
      {imported && <section className="result">
        <h3>Imported report · Not independently verified</h3>
        <p>Reported outcome: <strong>{imported.report.result.outcome}</strong></p>
        <p>Reported verification time: {imported.report.verifiedAt}</p>
        <details className="references">
          <summary>Full imported JSON</summary>
          <pre>{imported.text}</pre>
        </details>
        <div>
          <h4>Calculated digest · Keccak-256</h4>
          <code>{imported.digest}</code>
        </div>
        <div>
          <label htmlFor="expected-digest">Compare with a separately saved digest</label>
          <input id="expected-digest" value={expected} placeholder="0x…" autoComplete="off"
            spellCheck={false} onChange={event => setExpected(event.target.value)} />
          <strong role="status" className={expected && comparison !== 'Digest matches.' ? 'mismatch' : undefined}>
            {comparison}
          </strong>
        </div>
        <p>A match confirms agreement with the supplied digest. It does not prove factual accuracy or authorship.</p>
        <ReportRecheck key={imported.request} report={imported.report} />
      </section>}
    </section>
  )
}

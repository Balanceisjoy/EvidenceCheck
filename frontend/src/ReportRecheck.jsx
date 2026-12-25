import { useRef, useState } from 'react'
import { recheckReport, referenceLimit } from './recheck.js'

const messages = {
  reading: 'Reading reference…',
  checking: 'Checking the original registration on Sepolia…',
  invalid: 'Invalid registration reference. Use the separate JSON from a confirmed direct registration.',
  unavailable: 'Sepolia evidence unavailable or incomplete. Try again later.',
  missing: 'No registration found for the reference digest.',
  mismatch: 'Digest mismatch. The report differs from the verified registration.',
  verified: 'Report integrity verified against the direct Sepolia registration.'
}

export function ReportRecheck({ report }) {
  const [text, setText] = useState('')
  const [status, setStatus] = useState('')
  const revision = useRef(0)

  async function selectReference(event) {
    const file = event.target.files[0]
    event.target.value = ''
    if (!file) return
    const current = ++revision.current
    setText('')
    setStatus('reading')
    try {
      if (file.size > referenceLimit) throw new Error()
      const bytes = await file.arrayBuffer()
      if (current !== revision.current) return
      setText(new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes))
      setStatus('')
    } catch {
      if (current === revision.current) setStatus('invalid')
    }
  }

  async function check() {
    const current = ++revision.current
    setStatus('checking')
    const result = await recheckReport(report, text)
    if (current === revision.current) setStatus(result)
  }

  return (
    <section className="references">
      <h3>Check Sepolia registration</h3>
      <p>Use a trusted reference saved separately. This checks report integrity only. No wallet is needed.</p>
      <div>
        <label htmlFor="reference-file">Load registration reference · JSON up to 4 KiB</label>
        <input id="reference-file" type="file" accept=".json,application/json" onChange={selectReference} />
      </div>
      <div>
        <label htmlFor="reference-json">Registration reference JSON · paste or edit here</label>
        <textarea id="reference-json" rows={5} value={text} spellCheck={false} onChange={event => {
          ++revision.current
          setText(event.target.value)
          setStatus('')
        }} />
      </div>
      <p>Only public registration details are sent to PublicNode and, if evidence is unavailable, dRPC. The report stays local.</p>
      <button type="button" disabled={!text.trim() || status === 'checking'} onClick={check}>
        Check registration
      </button>
      <strong role="status">{messages[status]}</strong>
    </section>
  )
}

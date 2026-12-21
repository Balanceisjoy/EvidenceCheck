import { buildReport } from './report.js'
import { hashReport } from './reportHash.js'

// Prepare one immutable file for all downloads of this completed verification.
export function prepareExport(result, signal) {
  signal.throwIfAborted()
  const verifiedAt = new Date().toISOString()
  const report = buildReport(result, verifiedAt)
  const digest = hashReport(report)
  const name = 'evidencecheck-report-' + verifiedAt.replaceAll(':', '-') + '.json'
  const file = new File([JSON.stringify(report, null, 2)], name, { type: 'application/json' })
  return { result: report.result, verifiedAt, digest, file }
}

export function downloadReport(file) {
  const link = document.createElement('a')
  link.download = file.name
  link.href = URL.createObjectURL(file)
  try {
    link.click()
  } finally {
    // Let the browser start reading the file before releasing the temporary URL.
    setTimeout(() => URL.revokeObjectURL(link.href), 1000)
  }
}

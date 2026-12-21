import { keccak256, toUtf8Bytes } from 'ethers'
import { canonicalizeReport } from './reportCanonicalization.js'

// Hash the complete validated report. The digest stays outside the report.
export function hashReport(report) {
  const canonical = canonicalizeReport(report)
  return keccak256(toUtf8Bytes(canonical))
}

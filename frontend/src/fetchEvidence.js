export async function fetchEvidence(hash, signal, contract) {
  signal.throwIfAborted()
  const query = contract ? '?contract=' + encodeURIComponent(contract) : ''
  const response = await fetch('/api/transactions/' + hash + query, { signal })
  if (!response.ok && response.status !== 404) throw new Error('Lookup failed')
  const evidence = response.status === 404 ? null : await response.json()
  signal.throwIfAborted()
  return evidence
}

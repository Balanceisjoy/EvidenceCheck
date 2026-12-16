export async function getTransactionByHash(hash) {
  const apiKey = process.env.ETHERSCAN_API_KEY?.trim()
  if (!apiKey) {
    throw new Error('ETHERSCAN_API_KEY is missing')
  }

  const url = new URL('https://api.etherscan.io/v2/api')
  url.searchParams.set('chainid', '1')
  url.searchParams.set('module', 'proxy')
  url.searchParams.set('action', 'eth_getTransactionByHash')
  url.searchParams.set('txhash', hash)
  url.searchParams.set('apikey', apiKey)

  let response
  try {
    response = await fetch(url, { signal: AbortSignal.timeout(10000) })
  } catch {
    throw new Error('Etherscan request failed or timed out')
  }

  if (!response.ok) {
    throw new Error(`Etherscan returned HTTP ${response.status}`)
  }

  let data
  try {
    data = await response.json()
  } catch {
    throw new Error('Could not read Etherscan JSON')
  }

  if (data?.status === '0' || data?.error) {
    throw new Error('Etherscan reported an API error')
  }

  const transaction = data?.result
  if (transaction === null) {
    return null
  }

  if (typeof transaction?.hash !== 'string' || transaction.hash.toLowerCase() !== hash.toLowerCase()) {
    throw new Error('Missing or mismatched transaction hash')
  }

  return transaction
}

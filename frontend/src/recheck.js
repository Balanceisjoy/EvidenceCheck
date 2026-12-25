import { getAddress, isHexString, ZeroAddress } from 'ethers'
import { parseStrictJson } from './reportImport.js'
import { hashReport } from './reportHash.js'
import { checkRegistration, verifySepolia } from './confirmation.js'
import { abi, chainId, registry } from './registry.js'
import { SEPOLIA } from './wallet.js'

export const referenceLimit = 4096

function parseReference(text) {
  if (typeof text !== 'string' || text.length > referenceLimit) return null
  const ref = parseStrictJson(text)
  if (!ref || Array.isArray(ref) || typeof ref !== 'object' ||
      Object.keys(ref).length !== 4 || ref.chainId !== Number(SEPOLIA) ||
      !isHexString(ref.contractAddress, 20) || getAddress(ref.contractAddress) !== registry ||
      !isHexString(ref.digest, 32) || !isHexString(ref.transactionHash, 32)) return null
  return { digest: ref.digest.toLowerCase(), transactionHash: ref.transactionHash.toLowerCase() }
}

export async function recheckReport(report, text, rpc) {
  let ref
  try {
    ref = parseReference(text)
  } catch {
    return 'invalid'
  }
  if (!ref) return 'invalid'
  const calculated = hashReport(report)
  const status = await verifySepolia(reader => recheckWithReader(ref, reader), rpc,
    outcome => outcome === 'unavailable')
  if (status === 'verified' && calculated !== ref.digest) return 'mismatch'
  return status === 'pending' ? 'unavailable' : status
}

async function recheckWithReader(ref, rpc) {
  try {
    if (await rpc('eth_chainId') !== chainId) return 'unavailable'
    // Always use the trusted reference key, even when the file has changed.
    const data = abi.encodeFunctionData('lookup', [ref.digest])
    const raw = await rpc('eth_call', [{ to: registry, data }, 'latest'])
    const [exists, sender, timestamp] = abi.decodeFunctionResult('lookup', raw)
    if (abi.encodeFunctionResult('lookup', [exists, sender, timestamp]) !== raw.toLowerCase()) {
      return 'unavailable'
    }
    if (!exists) return sender === ZeroAddress && timestamp === 0n ? 'missing' : 'unavailable'
    if (sender === ZeroAddress || timestamp === 0n) return 'unavailable'

    const result = await checkRegistration({ ...ref, sender, expectedTimestamp: timestamp }, rpc)
    if (result.status === 'failed' || result.status === 'mismatch') return 'invalid'
    return result.status === 'confirmed' ? 'verified' : result.status
  } catch {
    return 'unavailable'
  }
}

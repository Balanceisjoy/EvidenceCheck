import { getAddress, Interface, isHexString } from 'ethers'
import { hashReport } from './reportHash.js'
import { SEPOLIA } from './wallet.js'

export const registry = '0xD35C872A6Bd7D36065c36EE2b54e807561B0953C'
export const chainId = '0x' + SEPOLIA.toString(16)
export const abi = new Interface([
  'function lookup(bytes32) view returns (bool, address, uint256)',
  'function register(bytes32)'
])

async function matchesWallet(provider, address) {
  const [accounts, chain] = await Promise.all([
    provider.request({ method: 'eth_accounts' }),
    provider.request({ method: 'eth_chainId' })
  ])
  return chain === chainId && Array.isArray(accounts) && accounts.length > 0 &&
    getAddress(accounts[0]) === address
}

// Keep the lock across account changes and report replacements in this page.
export function createRegistration(update) {
  const blocked = new Map()
  let busy = false

  async function submit(report, wallet, provider, currentWallet) {
    if (busy || !report?.file || !wallet.isSepolia || blocked.has(report.digest)) return
    const { file, digest, signal } = report
    const from = wallet.address
    const current = () => !signal.aborted && report.file === file &&
      report.digest === digest && currentWallet()
    busy = true
    let sending = false
    let message = 'Report or wallet changed. Check the current selection.'
    update({ digest, busy, message: 'Checking report and registry…' })
    try {
      if (!current() || hashReport(JSON.parse(await file.text())) !== digest) return
      if (!current() || !await matchesWallet(provider, from) || !current()) return
      const data = abi.encodeFunctionData('lookup', [digest])
      const result = await provider.request({
        method: 'eth_call', params: [{ to: registry, data }, 'latest']
      })
      if (!current()) return
      const [exists] = abi.decodeFunctionResult('lookup', result)
      if (exists) {
        message = 'Digest already registered.'
        blocked.set(digest, message)
        return
      }
      // The export File is immutable. Its signal is aborted on edit or a new lookup.
      if (!await matchesWallet(provider, from) || !current()) return
      const transaction = { from, to: registry, chainId, data: abi.encodeFunctionData('register', [digest]) }
      update({ digest, busy, message: 'Review the digest transaction in MetaMask.' })
      sending = true
      const hash = await provider.request({ method: 'eth_sendTransaction', params: [transaction] })
      if (!isHexString(hash, 32)) throw new Error()
      message = 'Transaction submitted. See the status below.'
      blocked.set(digest, message)
      return Object.freeze({ digest, sender: from, transactionHash: hash })
    } catch (error) {
      if (error?.code === 4001) message = 'Wallet request cancelled.'
      else if (!sending) message = 'Could not check the report, wallet or registry. Nothing sent.'
      else if (typeof error?.message === 'string' && error.message.includes('Digest already registered')) {
        message = 'Digest already registered.'
        blocked.set(digest, message)
      } else {
        message = 'Transaction failed or status unknown. Check MetaMask before retrying.'
        blocked.set(digest, message)
      }
    } finally {
      busy = false
      update({ digest, busy, message })
    }
  }

  return { submit, blocked }
}

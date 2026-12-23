import { getAddress } from 'ethers'

export const SEPOLIA = 11155111n

// Start only from a user click. Each session owns its provider listeners.
export function connectWallet(provider, update) {
  if (!provider?.isMetaMask || typeof provider.request !== 'function' ||
      typeof provider.on !== 'function' || typeof provider.removeListener !== 'function') {
    update({ message: 'MetaMask is not available. Enable it and try again.' })
    return
  }

  let active = true
  let authorized = false
  let revision = 0

  function dispose() {
    if (!active) return
    active = false
    provider.removeListener('accountsChanged', accountsChanged)
    provider.removeListener('chainChanged', refresh)
    provider.removeListener('disconnect', disconnect)
  }

  function stop(message) {
    if (!active) return
    dispose()
    update({ message })
  }

  function disconnect() {
    stop('Wallet disconnected.')
  }

  function accountsChanged(accounts) {
    if (!Array.isArray(accounts) || !accounts.length) disconnect()
    else refresh()
  }

  async function refresh() {
    if (!active || !authorized) return
    const current = ++revision
    update({ pending: true, message: 'Checking wallet and network…' })
    try {
      const [accounts, chain] = await Promise.all([
        provider.request({ method: 'eth_accounts' }),
        provider.request({ method: 'eth_chainId' })
      ])
      if (!active || current !== revision) return
      if (!Array.isArray(accounts) || !accounts.length) return disconnect()
      if (!/^0x[0-9a-f]{40}$/i.test(accounts[0]) || typeof chain !== 'string' ||
          !/^0x[0-9a-f]+$/i.test(chain)) throw new Error()
      const address = getAddress(accounts[0])
      const chainId = BigInt(chain)
      update({ address, chainId, isSepolia: chainId === SEPOLIA })
    } catch {
      if (current === revision) stop('Could not verify the wallet or network. Try again.')
    }
  }

  async function requestAccess() {
    update({ pending: true, message: 'Waiting for MetaMask…' })
    try {
      provider.on('accountsChanged', accountsChanged)
      provider.on('chainChanged', refresh)
      provider.on('disconnect', disconnect)
      const accounts = await provider.request({ method: 'eth_requestAccounts' })
      if (!active) return
      if (!Array.isArray(accounts) || !accounts.length) return disconnect()
      // Events may have changed the selected account during the prompt.
      authorized = true
      await refresh()
    } catch (error) {
      stop(error?.code === 4001 ? 'Wallet connection cancelled.' : 'Could not connect to MetaMask. Try again.')
    }
  }

  requestAccess()
  return dispose
}

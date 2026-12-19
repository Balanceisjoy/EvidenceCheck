// Appendix B TX2. Block hash and both indices are synthetic.
const contract = '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48'
const references = {
  transactionHash: '0x7cf858b6350d6b9eae281dfb84da0f880f3671b4af36d06b4887055530dd67d5',
  blockNumber: '0x' + (25523470).toString(16),
  blockHash: '0x' + 'ab'.repeat(32),
  transactionIndex: '0x0',
  logIndex: '0x12'
}
const topics = [
  '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef',
  '0x00000000000000000000000068d56baec4934775797599d435b5c2548d10c711',
  '0x000000000000000000000000fa7c7aac05b98bbbf552e0086e63378fe603ed0d'
]
const log = {
  ...references, address: contract, topics, removed: false,
  data: '0x' + '05f5e100'.padStart(64, '0')
}

export { contract, references, topics, log }

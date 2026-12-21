export function utcTime(value) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(value)) return null
  const iso = (value.length === 16 ? value + ':00' : value) + '.000Z'
  const date = new Date(iso)
  // Reject invalid dates that JavaScript would roll into the next month.
  if (Number.isNaN(date.getTime()) || date.toISOString() !== iso) return null
  return date.getTime()
}

export function validateClaim(values) {
  const errors = {}
  const twoStep = values.type === 'twoStep'
  if (!twoStep && values.type !== 'direct') errors.type = 'Choose a transfer type.'
  if (twoStep && values.asset !== 'ETH') errors.asset = 'Two-step transfers require ETH.'
  if (!twoStep && !['ETH', 'ERC-20'].includes(values.asset)) errors.asset = 'Choose ETH or ERC-20.'

  const addresses = ['sender', 'recipient']
  if (twoStep) addresses.push('intermediate')
  if (!twoStep && values.asset === 'ERC-20') addresses.push('contract')
  for (const field of addresses) {
    if (!/^0x[0-9a-fA-F]{40}$/.test(values[field])) {
      errors[field] = 'Enter 0x followed by 40 hexadecimal characters (0–9, a–f).'
    }
  }

  for (const field of twoStep ? ['hash', 'secondHash'] : ['hash']) {
    if (!/^0x[0-9a-fA-F]{64}$/.test(values[field])) {
      errors[field] = 'Enter 0x followed by 64 hexadecimal characters (0–9, a–f).'
    }
  }
  if (twoStep && !errors.hash && !errors.secondHash &&
      values.hash.toLowerCase() === values.secondHash.toLowerCase()) {
    errors.secondHash = 'Use a different transaction hash for the second transfer.'
  }

  for (const field of twoStep ? ['amount', 'secondAmount'] : ['amount']) {
    const amount = values[field]
    if (typeof amount !== 'string' || !/^\d+(\.\d+)?$/.test(amount) || !/[1-9]/.test(amount)) {
      errors[field] = 'Enter a positive amount using digits and a decimal point, e.g. 0.1.'
    } else if (values.asset === 'ETH' && amount.split('.')[1]?.length > 18) {
      errors[field] = 'ETH allows up to 18 decimal places.'
    }
  }

  const start = utcTime(values.start)
  const end = utcTime(values.end)
  if (start === null) errors.start = 'Enter a valid UTC start date and time.'
  if (end === null) errors.end = 'Enter a valid UTC end date and time.'
  if (start !== null && end !== null && end <= start) {
    errors.end = 'The end must be later than the start.'
  }
  return errors
}

// Validate calendar and clock fields without changing the original UTC text.
export function isReportTime(value) {
  if (typeof value !== 'string') return false
  const match = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?)(?:\.\d+)?Z$/.exec(value)
  return match !== null && utcTime(match[1]) !== null
}

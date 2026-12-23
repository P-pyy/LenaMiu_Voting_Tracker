const emailAddressPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function isEmailAddress(value: string): boolean {
  return emailAddressPattern.test(value)
}

export function parseBulkEmailAddresses(value: string): string[] {
  return value
    .split(/[\s,;]+/)
    .map((entry) => entry.replace(/^[<"'(]+|[>"')]+$/g, ''))
    .filter(Boolean)
}

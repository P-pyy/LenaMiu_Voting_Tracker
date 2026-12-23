const X_USERNAME_PATTERN = /^[A-Za-z0-9_]{1,15}$/

export function normalizeXUsername(value: string): string {
  const username = value.trim().replace(/^@/, '')
  if (!X_USERNAME_PATTERN.test(username)) {
    throw new Error(
      'Enter a valid X username using 1–15 letters, numbers, or underscores.',
    )
  }

  return username.toLowerCase()
}

export function getAuthEmailForUsername(value: string): string {
  return `x-${normalizeXUsername(value)}@login.lenamiu.invalid`
}

export function normalizeGumberbearAnswer(value: string): string {
  const answer = value.trim()
  if (!answer) {
    throw new Error('Please answer how long you have been a Gumberbear.')
  }
  if (answer.length > 160) {
    throw new Error('Your answer must be 160 characters or fewer.')
  }
  return answer
}

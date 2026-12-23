import { describe, expect, it } from 'vitest'
import {
  getAuthEmailForUsername,
  normalizeXUsername,
  normalizeGumberbearAnswer,
} from './auth'

describe('X username authentication mapping', () => {
  it('normalizes a username into the synthetic Supabase Auth email', () => {
    expect(getAuthEmailForUsername(' @Team_Member ')).toBe(
      'x-team_member@login.lenamiu.invalid',
    )
  })

  it('rejects usernames that cannot map to an X username', () => {
    expect(() => normalizeXUsername('not a username')).toThrow('Enter a valid X username')
    expect(() => normalizeXUsername('@too-long-username')).toThrow()
  })

  it('requires a non-empty Gumberbear answer within the allowed length', () => {
    expect(() => normalizeGumberbearAnswer('  ')).toThrow(
      'Please answer how long you have been a Gumberbear.',
    )
    expect(() => normalizeGumberbearAnswer('a'.repeat(161))).toThrow(
      '160 characters or fewer',
    )
    expect(normalizeGumberbearAnswer(' Since 2021 ')).toBe('Since 2021')
  })
})

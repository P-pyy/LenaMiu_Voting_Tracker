import { describe, expect, it } from 'vitest'
import { isEmailAddress, parseBulkEmailAddresses } from './emailAddresses'

describe('bulk email address parsing', () => {
  it('accepts addresses separated by lines, commas, semicolons, or spaces', () => {
    expect(
      parseBulkEmailAddresses(
        ' first@example.com,second@example.com;\n<third@example.com> fourth@example.com ',
      ),
    ).toEqual([
      'first@example.com',
      'second@example.com',
      'third@example.com',
      'fourth@example.com',
    ])
  })

  it('preserves invalid entries so the form can reject the whole batch', () => {
    const entries = parseBulkEmailAddresses('valid@example.com,not-an-email')

    expect(entries.filter((entry) => !isEmailAddress(entry))).toEqual(['not-an-email'])
  })
})

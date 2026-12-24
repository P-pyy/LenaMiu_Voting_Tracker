import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  getOpenInboxAccount,
  getOpenInboxEmail,
  listOpenInboxEmails,
} from './openInboxAdmin'

const functionsHarness = vi.hoisted(() => ({
  invoke: vi.fn(),
}))

vi.mock('../lib/supabase', () => ({
  supabase: { functions: { invoke: functionsHarness.invoke } },
}))

describe('OpenInbox admin service', () => {
  beforeEach(() => {
    functionsHarness.invoke.mockReset()
  })

  it('explains when the Supabase Edge Function cannot be reached', async () => {
    const fetchFailure = new Error('Failed to send a request to the Edge Function')
    fetchFailure.name = 'FunctionsFetchError'
    functionsHarness.invoke.mockResolvedValue({ data: null, error: fetchFailure })

    await expect(getOpenInboxAccount()).rejects.toThrow(
      'Could not reach the Supabase Edge Function. Confirm openinbox-admin is deployed and its CORS preflight is allowed.',
    )
  })

  it('lists inbox messages through the admin Edge Function', async () => {
    functionsHarness.invoke.mockResolvedValue({
      data: {
        emails: [
          {
            id: 'email-1',
            from: 'sender@example.com',
            subject: 'Confirm your email',
            receivedAt: '2026-12-24T00:00:00.000Z',
            isRead: false,
            hasAttachments: false,
            preview: 'Your code is 516402',
            codes: ['516402'],
          },
        ],
        total: 1,
        page: 1,
        limit: 30,
        hasMore: false,
      },
      error: null,
    })

    await expect(listOpenInboxEmails('inbox-1', 1)).resolves.toMatchObject({
      total: 1,
      emails: [{ id: 'email-1', codes: ['516402'] }],
    })
    expect(functionsHarness.invoke).toHaveBeenCalledWith('openinbox-admin', {
      body: { action: 'emails', inboxId: 'inbox-1', page: 1 },
      signal: undefined,
    })
  })

  it('retrieves plain-text content for one message through the admin Edge Function', async () => {
    functionsHarness.invoke.mockResolvedValue({
      data: {
        email: {
          id: 'email-1',
          from: 'sender@example.com',
          subject: 'Confirm your email',
          receivedAt: '2026-12-24T00:00:00.000Z',
          isRead: true,
          hasAttachments: false,
          codes: ['516402'],
          text: 'Your code is 516402',
        },
      },
      error: null,
    })

    await expect(getOpenInboxEmail('email-1')).resolves.toMatchObject({
      id: 'email-1',
      text: 'Your code is 516402',
    })
    expect(functionsHarness.invoke).toHaveBeenCalledWith('openinbox-admin', {
      body: { action: 'email', emailId: 'email-1' },
      signal: undefined,
    })
  })
})

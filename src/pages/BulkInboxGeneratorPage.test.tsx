import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { Session } from '@supabase/supabase-js'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext, type AuthContextValue } from '../contexts/auth-context'
import { RequireAdmin } from '../routes/ProtectedRoutes'
import * as openInboxAdmin from '../services/openInboxAdmin'
import type { OpenInbox } from '../services/openInboxAdmin'
import BulkInboxGeneratorPage from './BulkInboxGeneratorPage'

vi.mock('../components/dashboard/DashboardSidebar', () => ({
  default: () => <aside aria-label="Dashboard sidebar" />,
}))

vi.mock('../services/openInboxAdmin', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../services/openInboxAdmin')>()
  return {
    ...actual,
    createOpenInbox: vi.fn(),
    deleteOpenInbox: vi.fn(),
    getOpenInboxAccount: vi.fn(),
    getOpenInboxEmail: vi.fn(),
    getOpenInboxDetails: vi.fn(),
    listOpenInboxEmails: vi.fn(),
    listOpenInboxes: vi.fn(),
  }
})

const adminSession: Session = {
  access_token: 'admin-access-token',
  refresh_token: 'admin-refresh-token',
  expires_in: 3600,
  token_type: 'bearer',
  user: {
    id: 'admin-1',
    app_metadata: { provider: 'email', providers: ['email'] },
    user_metadata: {},
    aud: 'authenticated',
    created_at: '2026-12-24T00:00:00.000Z',
  },
}

const account = {
  tier: 'Pro',
  dailyLimit: 3000,
  remaining: 100,
  resetsAt: null,
  inboxCount: 0,
  maxInboxes: 10,
}

let inboxes: OpenInbox[] = []
let createSequence = 0

function createInbox(index: number, emailCount?: number): OpenInbox {
  return {
    id: `test-inbox-${index}`,
    email: `test-${index}@openinbox.io`,
    createdAt: '2026-12-24T00:00:00.000Z',
    expiresAt: '2026-12-31T00:00:00.000Z',
    ...(emailCount === undefined ? {} : { emailCount }),
  }
}

function adminAuth(role: 'admin' | 'member' = 'admin'): AuthContextValue {
  return {
    session: adminSession,
    profile: {
      id: `${role}-1`,
      x_username: `${role}_user`,
      display_name: role,
      gumberbear_answer: '',
      role,
      is_approved: true,
    },
    loading: false,
    configured: true,
    error: '',
    profileRealtimeError: '',
    signIn: async () => {},
    signOut: async () => {},
  }
}

function renderPage(role: 'admin' | 'member' = 'admin') {
  render(
    <AuthContext.Provider value={adminAuth(role)}>
      <MemoryRouter initialEntries={['/dashboard/admin/bulk-inbox-generator']}>
        <Routes>
          <Route element={<RequireAdmin />}>
            <Route
              path="/dashboard/admin/bulk-inbox-generator"
              element={<BulkInboxGeneratorPage />}
            />
          </Route>
          <Route path="/admin/login" element={<p>Admin sign in</p>} />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  )
}

async function createDefaultInbox() {
  const inbox = createInbox(++createSequence)
  inboxes.unshift(inbox)
  return { inbox, rateLimit: { remaining: 98 } }
}

describe('BulkInboxGeneratorPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    inboxes = []
    createSequence = 0
    vi.mocked(openInboxAdmin.getOpenInboxAccount).mockResolvedValue(account)
    vi.mocked(openInboxAdmin.getOpenInboxEmail).mockResolvedValue({
      id: 'email-1',
      from: 'sender@example.com',
      subject: 'Confirm your email',
      receivedAt: '2026-12-24T00:00:00.000Z',
      isRead: true,
      hasAttachments: false,
      codes: ['516402'],
      text: 'Your verification code is 516402',
    })
    vi.mocked(openInboxAdmin.listOpenInboxEmails).mockResolvedValue({
      emails: [],
      total: 0,
      page: 1,
      limit: 10,
      hasMore: false,
    })
    vi.mocked(openInboxAdmin.listOpenInboxes).mockImplementation(
      async (limit, offset) => ({
        inboxes: inboxes.slice(offset, offset + limit),
        total: inboxes.length,
        limit,
        offset,
      }),
    )
    vi.mocked(openInboxAdmin.createOpenInbox).mockImplementation(createDefaultInbox)
    vi.mocked(openInboxAdmin.deleteOpenInbox).mockResolvedValue(undefined)
    vi.mocked(openInboxAdmin.getOpenInboxDetails).mockImplementation(async (inboxId) => {
      const inbox = inboxes.find((entry) => entry.id === inboxId)
      if (!inbox) throw new Error('Inbox not found.')
      return { ...inbox, isExpired: false }
    })
    vi.spyOn(window, 'confirm').mockReturnValue(true)
  })

  it('creates a requested batch and shows only provider-confirmed inboxes', async () => {
    const user = userEvent.setup()
    renderPage()

    await screen.findByText('No inboxes have been created yet.')
    await user.selectOptions(screen.getByLabelText('Count'), '10')
    await user.type(screen.getByLabelText('Username'), 'qarun')
    await user.selectOptions(screen.getByLabelText('Domain'), 'mailflapbox.click')
    await user.click(screen.getByRole('button', { name: 'Create' }))

    expect(await screen.findByText('Done.')).toBeInTheDocument()
    expect(openInboxAdmin.createOpenInbox).toHaveBeenCalledTimes(10)
    const prefixes = vi
      .mocked(openInboxAdmin.createOpenInbox)
      .mock.calls.map(([options]) => options.prefix)
    expect(new Set(prefixes).size).toBe(10)
    expect(prefixes.every((value) => /^[a-z0-9]+$/.test(value ?? ''))).toBe(true)
    expect(prefixes.every((value) => value?.startsWith('qarun'))).toBe(true)
    expect(
      vi
        .mocked(openInboxAdmin.createOpenInbox)
        .mock.calls.map(([options]) => options.domain),
    ).toEqual(Array(10).fill(undefined))
    expect(await screen.findByText('test-1@openinbox.io')).toBeInTheDocument()
    expect(screen.getByText('test-2@openinbox.io')).toBeInTheDocument()
  })

  it('shows count choices from 5 to 100 in steps of 5', async () => {
    const user = userEvent.setup()
    renderPage()

    await screen.findByText('No inboxes have been created yet.')
    const count = screen.getByLabelText('Count') as HTMLSelectElement
    expect(count).toHaveValue('5')
    expect(Array.from(count.options).map((option) => Number(option.value))).toEqual(
      Array.from({ length: 20 }, (_, index) => (index + 1) * 5),
    )
    await user.selectOptions(count, '100')
    expect(count).toHaveValue('100')
  })

  it('fetches only the visible inbox page and requests the next page on demand', async () => {
    const user = userEvent.setup()
    inboxes = Array.from({ length: 25 }, (_, index) => createInbox(index + 1))
    renderPage()

    expect(await screen.findByText('test-1@openinbox.io')).toBeInTheDocument()
    expect(screen.queryByText('test-21@openinbox.io')).not.toBeInTheDocument()
    expect(openInboxAdmin.listOpenInboxes).toHaveBeenCalledWith(
      20,
      0,
      expect.any(AbortSignal),
    )

    await user.click(screen.getByRole('button', { name: 'Next' }))

    expect(await screen.findByText('test-21@openinbox.io')).toBeInTheDocument()
    expect(openInboxAdmin.listOpenInboxes).toHaveBeenCalledWith(
      20,
      20,
      expect.any(AbortSignal),
    )
  })

  it('loads message summaries only when the administrator opens an inbox', async () => {
    const user = userEvent.setup()
    inboxes = [createInbox(1, 1)]
    vi.mocked(openInboxAdmin.listOpenInboxEmails).mockResolvedValue({
      emails: [
        {
          id: 'email-1',
          from: 'sender@example.com',
          subject: 'Confirm your email',
          receivedAt: '2026-12-24T00:00:00.000Z',
          isRead: false,
          hasAttachments: false,
          preview: 'Your verification code is 516402',
          codes: ['516402'],
        },
      ],
      total: 1,
      page: 1,
      limit: 10,
      hasMore: false,
    })

    renderPage()

    expect(await screen.findByText('test-1@openinbox.io')).toBeInTheDocument()
    expect(screen.queryByText('Confirm your email')).not.toBeInTheDocument()
    expect(openInboxAdmin.listOpenInboxEmails).not.toHaveBeenCalled()

    await user.click(
      screen.getByRole('button', { name: 'View messages for test-1@openinbox.io' }),
    )

    expect(await screen.findByText('Confirm your email')).toBeInTheDocument()
    expect(screen.getByText('516402')).toBeInTheDocument()
    expect(openInboxAdmin.listOpenInboxEmails).toHaveBeenCalledWith(
      'test-inbox-1',
      1,
      expect.any(AbortSignal),
    )
    expect(openInboxAdmin.getOpenInboxEmail).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: 'Read full email' }))
    expect(
      await screen.findByText('Your verification code is 516402', { selector: 'pre' }),
    ).toBeInTheDocument()
    expect(openInboxAdmin.getOpenInboxEmail).toHaveBeenCalledWith(
      'email-1',
      expect.any(AbortSignal),
    )
  })

  it('shows TBO verification codes centered without raw TBO header or full email', async () => {
    const user = userEvent.setup()
    inboxes = [createInbox(1, 1)]
    const receivedAt = new Date(Date.now() + 60 * 60 * 1000).toISOString()
    vi.mocked(openInboxAdmin.listOpenInboxEmails).mockResolvedValue({
      emails: [
        {
          id: 'email-tbo',
          from: 'TBO AWARDS Official',
          subject: 'Verify your email for TBO AWARDS Official',
          receivedAt,
          isRead: false,
          hasAttachments: true,
          preview:
            'Your verification code TBO AWARDS Official HEY NADIA7132737 Use this always',
          codes: ['317402'],
        },
      ],
      total: 1,
      page: 1,
      limit: 10,
      hasMore: false,
    })
    renderPage()

    await screen.findByText('test-1@openinbox.io')
    await user.click(
      screen.getByRole('button', { name: 'View messages for test-1@openinbox.io' }),
    )
    expect(await screen.findByText('317402')).toBeInTheDocument()
    expect(screen.getByText('317402').closest('.bulk-inbox-tbo-code')).not.toBeNull()
    expect(
      screen.queryByText(
        'Your verification code TBO AWARDS Official HEY NADIA7132737 Use this always',
      ),
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'Read full email' }),
    ).not.toBeInTheDocument()
  })

  it('hides TBO verification messages five minutes after receipt without hiding other mail', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-24T00:00:00.000Z'))
    try {
      inboxes = [createInbox(1, 2)]
      vi.mocked(openInboxAdmin.listOpenInboxEmails).mockResolvedValue({
        emails: [
          {
            id: 'email-tbo-expiring',
            from: 'TBO AWARDS Official',
            subject: 'Verify your TBO account',
            receivedAt: '2026-12-24T00:00:00.000Z',
            isRead: false,
            hasAttachments: false,
            codes: ['317402'],
          },
          {
            id: 'email-other',
            from: 'updates@example.com',
            subject: 'Account update',
            receivedAt: '2026-12-24T00:00:00.000Z',
            isRead: false,
            hasAttachments: false,
            codes: [],
          },
        ],
        total: 2,
        page: 1,
        limit: 10,
        hasMore: false,
      })

      renderPage()

      await act(async () => {
        await Promise.resolve()
      })

      fireEvent.click(
        screen.getByRole('button', { name: 'View messages for test-1@openinbox.io' }),
      )

      await act(async () => {
        await Promise.resolve()
      })

      expect(screen.getByText('Verify your TBO account')).toBeInTheDocument()
      expect(screen.getByText('Account update')).toBeInTheDocument()

      await act(async () => {
        await vi.advanceTimersByTimeAsync(5 * 60 * 1000)
      })

      expect(screen.queryByText('Verify your TBO account')).not.toBeInTheDocument()
      expect(screen.getByText('Account update')).toBeInTheDocument()
      expect(
        screen.getByText(
          'One TBO verification message is hidden from this view after 5 minutes. OpenInbox retains it.',
        ),
      ).toBeInTheDocument()
      expect(openInboxAdmin.deleteOpenInbox).not.toHaveBeenCalled()
    } finally {
      vi.useRealTimers()
    }
  })

  it('does not poll inboxes and keeps manual refresh available', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
    try {
      inboxes = [createInbox(1, 1)]
      renderPage()

      await screen.findByText('test-1@openinbox.io')
      expect(openInboxAdmin.listOpenInboxes).toHaveBeenCalledTimes(1)
      expect(openInboxAdmin.listOpenInboxEmails).not.toHaveBeenCalled()

      await act(async () => {
        await vi.advanceTimersByTimeAsync(24 * 60 * 60 * 1000)
      })
      expect(openInboxAdmin.listOpenInboxes).toHaveBeenCalledTimes(1)

      fireEvent.click(screen.getByRole('button', { name: 'Refresh inbox list' }))
      await act(async () => {
        await Promise.resolve()
      })
      expect(openInboxAdmin.listOpenInboxes).toHaveBeenCalledTimes(2)
    } finally {
      vi.useRealTimers()
    }
  })

  it('uses a lowercase batch prefix for a 5-inbox batch', async () => {
    const user = userEvent.setup()
    renderPage()

    await screen.findByText('No inboxes have been created yet.')
    await user.type(screen.getByLabelText('Username'), 'LenaMiu')
    await user.selectOptions(screen.getByLabelText('Domain'), 'mailflapbox.click')
    await user.click(screen.getByRole('button', { name: 'Create' }))

    await screen.findByText('Done.')
    expect(openInboxAdmin.createOpenInbox).toHaveBeenCalledTimes(5)
    const prefixes = vi
      .mocked(openInboxAdmin.createOpenInbox)
      .mock.calls.map(([options]) => options.prefix)
    expect(prefixes.every((value) => value?.startsWith('lenamiu'))).toBe(true)
    expect(new Set(prefixes).size).toBe(5)
  })

  it('rejects special characters in the custom email name', async () => {
    const user = userEvent.setup()
    renderPage()

    await screen.findByText('No inboxes have been created yet.')
    await user.type(screen.getByLabelText('Username'), 'lena-miu')
    await user.click(screen.getByRole('button', { name: 'Create' }))

    expect(screen.getByRole('alert')).toHaveTextContent('letters or numbers')
    expect(openInboxAdmin.createOpenInbox).not.toHaveBeenCalled()
  })

  it('shows all supported domains and defaults to anybox.lat', async () => {
    const user = userEvent.setup()
    renderPage()

    await screen.findByText('No inboxes have been created yet.')
    const domainSelect = screen.getByLabelText('Domain')
    expect(domainSelect).toHaveValue('anybox.lat')
    expect(
      Array.from((domainSelect as HTMLSelectElement).options).map(
        (option) => option.textContent,
      ),
    ).toEqual(['@anybox.lat', '@mailflapbox.click', '@inboxy.click', '@changepulse.io'])

    await user.click(screen.getByRole('button', { name: 'Create' }))
    expect(openInboxAdmin.createOpenInbox).toHaveBeenCalledWith(
      expect.not.objectContaining({ domain: expect.anything() }),
      expect.any(AbortSignal),
    )
  })

  it('reports partial failures and stops the batch on a provider rate limit', async () => {
    const user = userEvent.setup()
    vi.mocked(openInboxAdmin.createOpenInbox)
      .mockImplementationOnce(createDefaultInbox)
      .mockRejectedValue(
        new openInboxAdmin.OpenInboxAdminError('OpenInbox rate limit reached.', 429),
      )
    renderPage()

    await screen.findByText('No inboxes have been created yet.')
    await user.selectOptions(screen.getByLabelText('Count'), '10')
    await user.click(screen.getByRole('button', { name: 'Create' }))

    expect(
      await screen.findByText('Rate limit reached. Remaining inboxes were not created.'),
    ).toBeInTheDocument()
    expect(screen.getByText('Created: 1')).toBeInTheDocument()
    expect(screen.getByText('Failed: 9')).toBeInTheDocument()
    expect(openInboxAdmin.createOpenInbox).toHaveBeenCalledTimes(10)
  })

  it('cancels the active request and retains any confirmed creations', async () => {
    const user = userEvent.setup()
    vi.mocked(openInboxAdmin.createOpenInbox).mockImplementation(
      (_options, signal) =>
        new Promise((_resolve, reject) => {
          signal?.addEventListener(
            'abort',
            () => reject(new DOMException('Aborted', 'AbortError')),
            { once: true },
          )
        }),
    )
    renderPage()

    await screen.findByText('No inboxes have been created yet.')
    await user.click(screen.getByRole('button', { name: 'Create' }))
    await vi.waitFor(() =>
      expect(openInboxAdmin.createOpenInbox).toHaveBeenCalledTimes(5),
    )
    expect(
      vi.mocked(openInboxAdmin.createOpenInbox).mock.calls[0]?.[0].domain,
    ).toBeUndefined()
    await user.click(screen.getByRole('button', { name: 'Cancel' }))

    expect(
      await screen.findByText('Cancelled. Created inboxes are kept.'),
    ).toBeInTheDocument()
  })

  it('redirects non-admin users away from the generator', async () => {
    renderPage('member')

    expect(await screen.findByText('Admin sign in')).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Bulk Inbox Generator' })).toBeNull()
    expect(openInboxAdmin.listOpenInboxes).not.toHaveBeenCalled()
    expect(openInboxAdmin.listOpenInboxEmails).not.toHaveBeenCalled()
  })
})

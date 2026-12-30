import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext, type AuthContextValue } from '../contexts/auth-context'
import type { AccountSubmissionBatch } from '../types/dashboard'
import AccountSubmissionPage from './AccountSubmissionPage'

const accountSubmissionsMock = vi.hoisted(() => {
  const harness = {
    listAccountSubmissionBatches: vi.fn(),
    onChange: null as null | (() => void),
    onStatusChange: null as
      | null
      | ((status: 'connected' | 'reconnected' | 'disconnected', error?: Error) => void),
    submitAccountRequests: vi.fn(),
    subscribeToAccountSubmissionChanges: vi.fn(
      (
        onChange: () => void,
        onStatusChange: (
          status: 'connected' | 'reconnected' | 'disconnected',
          error?: Error,
        ) => void,
      ) => {
        harness.onChange = onChange
        harness.onStatusChange = onStatusChange
        return vi.fn()
      },
    ),
  }
  return harness
})

vi.mock('../components/dashboard/DashboardSidebar', () => ({
  default: () => <aside aria-label="Dashboard sidebar" />,
}))

vi.mock('../services/accountSubmissions', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../services/accountSubmissions')>()
  return { ...actual, ...accountSubmissionsMock }
})

const batch: AccountSubmissionBatch = {
  submission_batch_id: 'batch-1',
  submitter_name: 'team_member',
  platform: 'tbo',
  created_at: '2026-12-25T10:00:00.000Z',
  total_accounts: 3,
  pending_accounts: 2,
  approved_accounts: 1,
  rejected_accounts: 0,
  approved_by_admins: ['dcislwys7'],
  rejected_by_admins: [],
  pending_availability_accounts: 0,
  next_availability_at: null,
}

function renderPage(role: 'admin' | 'member' = 'member') {
  const auth: AuthContextValue = {
    session: null,
    profile: {
      id: 'member-1',
      x_username: 'team_member',
      display_name: 'Team Member',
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

  return render(
    <AuthContext.Provider value={auth}>
      <MemoryRouter>
        <AccountSubmissionPage />
      </MemoryRouter>
    </AuthContext.Provider>,
  )
}

describe('AccountSubmissionPage', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  beforeEach(() => {
    vi.clearAllMocks()
    accountSubmissionsMock.onChange = null
    accountSubmissionsMock.onStatusChange = null
    accountSubmissionsMock.listAccountSubmissionBatches.mockResolvedValue([])
    accountSubmissionsMock.submitAccountRequests.mockResolvedValue(undefined)
  })

  it('shows shared batch history with submitter, count, platform, and status totals', async () => {
    accountSubmissionsMock.listAccountSubmissionBatches.mockResolvedValue([batch])
    renderPage()

    expect(screen.queryByLabelText('Optional Notes')).not.toBeInTheDocument()
    expect(
      screen.queryByPlaceholderText('Optional account notes'),
    ).not.toBeInTheDocument()
    expect(
      screen.queryByText(/Only email addresses and account metadata/),
    ).not.toBeInTheDocument()

    expect(
      screen
        .getByRole('button', { name: 'Thailand Box Office' })
        .querySelector('img')
        ?.getAttribute('src'),
    ).toBe('/images/mascots/tbo_logo.jpg')

    expect(
      screen.getByRole('heading', { name: 'Submission History' }),
    ).toBeInTheDocument()
    expect(
      screen.queryByText(
        'See account batches submitted by every team member, including admins.',
      ),
    ).not.toBeInTheDocument()

    const history = await screen.findByRole('table')
    const row = await within(history).findByRole('row', { name: /team_member/ })
    expect(within(row).getByText('3')).toBeInTheDocument()
    expect(within(row).getByText('Thailand Box Office')).toBeInTheDocument()
    expect(within(row).getByText('Pending: 2')).toBeInTheDocument()
    expect(within(row).queryByText(/Pending by admin/)).not.toBeInTheDocument()
    expect(within(row).getByText('Accepted by admin dcislwys7')).toBeInTheDocument()
  })

  it('shows the reviewers for both accepted and rejected accounts', async () => {
    accountSubmissionsMock.listAccountSubmissionBatches.mockResolvedValue([
      {
        ...batch,
        pending_accounts: 0,
        rejected_accounts: 2,
        rejected_by_admins: ['admin_one', 'admin_two'],
      },
    ])
    renderPage()

    const history = await screen.findByRole('table')
    expect(within(history).getByText('Accepted by admin dcislwys7')).toBeInTheDocument()
    expect(
      within(history).getByText('Rejected by admins admin_one, admin_two'),
    ).toBeInTheDocument()
  })

  it('marks accepted accounts as pending availability until their release time', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-30T12:00:00.000Z'))
    accountSubmissionsMock.listAccountSubmissionBatches
      .mockResolvedValueOnce([
        {
          ...batch,
          pending_accounts: 0,
          pending_availability_accounts: 2,
          next_availability_at: new Date(Date.now() + 60 * 60_000).toISOString(),
        },
      ])
      .mockResolvedValue([
        {
          ...batch,
          pending_accounts: 0,
        },
      ])
    renderPage()

    await act(async () => {
      vi.runAllTicks()
      await Promise.resolve()
      await Promise.resolve()
    })
    expect(screen.getByText('Pending: 60 mins')).toBeInTheDocument()
    expect(screen.queryByText('Accepted by admin dcislwys7')).not.toBeInTheDocument()

    await act(async () => {
      await vi.advanceTimersByTimeAsync(30 * 60_000)
      await Promise.resolve()
      await Promise.resolve()
    })

    expect(screen.getByText('Pending: 30 mins')).toBeInTheDocument()
    expect(screen.queryByText('Accepted by admin dcislwys7')).not.toBeInTheDocument()

    await act(async () => {
      await vi.advanceTimersByTimeAsync(30 * 60_000 + 100)
      await Promise.resolve()
      await Promise.resolve()
    })

    expect(screen.queryByText('Pending: 60 mins')).not.toBeInTheDocument()
    expect(screen.getByText('Accepted by admin dcislwys7')).toBeInTheDocument()
    expect(accountSubmissionsMock.listAccountSubmissionBatches).toHaveBeenCalledTimes(2)
  })

  it('does not show a warning when realtime history disconnects', async () => {
    renderPage()

    await act(async () => {
      accountSubmissionsMock.onStatusChange?.('disconnected', new Error('offline'))
    })

    expect(
      screen.queryByText(/Live history updates are unavailable/),
    ).not.toBeInTheDocument()
    expect(screen.queryByText(/Live updates are unavailable/)).not.toBeInTheDocument()
  })

  it('shows compact mobile Gmail summaries with abbreviated platform names', async () => {
    accountSubmissionsMock.listAccountSubmissionBatches.mockResolvedValue([
      batch,
      {
        ...batch,
        submission_batch_id: 'batch-2',
        platform: 'line',
        total_accounts: 100,
      },
    ])
    renderPage()

    const history = await screen.findByRole('table')
    expect(await within(history).findByText('3 TBO Gmail')).toBeInTheDocument()
    expect(within(history).getByText('100 LINE Gmail')).toBeInTheDocument()
  })

  it('surfaces Supabase object errors when shared history cannot load', async () => {
    accountSubmissionsMock.listAccountSubmissionBatches.mockRejectedValue({
      message: 'Migration function is missing.',
    })
    renderPage()

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Migration function is missing.',
    )
  })

  it('submits one account and refreshes the shared history', async () => {
    const user = userEvent.setup()
    accountSubmissionsMock.listAccountSubmissionBatches
      .mockResolvedValueOnce([])
      .mockResolvedValue([batch])
    renderPage()

    await user.type(await screen.findByLabelText(/^Email Address/), 'account@example.com')
    await user.click(screen.getByRole('button', { name: 'Thailand Box Office' }))
    await user.click(screen.getByRole('button', { name: 'Submit Account' }))

    expect(accountSubmissionsMock.submitAccountRequests).toHaveBeenCalledWith(
      ['account@example.com'],
      'tbo',
      '',
    )
    expect(
      await screen.findByText(
        'Submission sent for admin approval. Accepted accounts appear 60 minutes after approval.',
      ),
    ).toBeInTheDocument()
    const history = screen.getByRole('table')
    expect(await within(history).findByText('@team_member')).toBeInTheDocument()
    expect(within(history).getByText('Pending: 2')).toBeInTheDocument()
  })

  it('delays admin-submitted accounts without pending review', async () => {
    const user = userEvent.setup()
    const approvedBatch: AccountSubmissionBatch = {
      ...batch,
      total_accounts: 1,
      pending_accounts: 0,
      approved_accounts: 1,
      approved_by_admins: ['dcislwys7'],
    }
    accountSubmissionsMock.listAccountSubmissionBatches
      .mockResolvedValueOnce([])
      .mockResolvedValue([approvedBatch])
    renderPage('admin')

    expect(
      screen.getByText(
        'Admin-submitted accounts appear on the dashboard 60 minutes after submission.',
      ),
    ).toBeInTheDocument()
    await user.type(await screen.findByLabelText(/^Email Address/), 'admin@example.com')
    await user.click(screen.getByRole('button', { name: 'Submit Account' }))

    expect(accountSubmissionsMock.submitAccountRequests).toHaveBeenCalledWith(
      ['admin@example.com'],
      'line',
      '',
    )
    expect(
      await screen.findByText(
        'Accounts submitted. They will appear on the dashboard after 60 minutes.',
      ),
    ).toBeInTheDocument()
    const history = screen.getByRole('table')
    expect(within(history).getByText('Accepted by admin dcislwys7')).toBeInTheDocument()
  })

  it('submits more than 100 bulk addresses and rejects duplicates before sending', async () => {
    const user = userEvent.setup()
    renderPage()

    await user.click(await screen.findByRole('button', { name: 'Bulk Submit' }))
    const emailList = screen.getByLabelText(/^Email Address List/)
    const addresses = Array.from(
      { length: 101 },
      (_, index) => `account${index}@example.com`,
    )
    fireEvent.change(emailList, { target: { value: addresses.join(', ') } })
    expect(
      screen.queryByText(/Up to 100 accounts per submission/),
    ).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Submit Account' }))

    expect(accountSubmissionsMock.submitAccountRequests).toHaveBeenCalledWith(
      addresses,
      'line',
      '',
    )

    await user.clear(emailList)
    await user.type(emailList, 'duplicate@example.com duplicate@example.com')
    await user.click(screen.getByRole('button', { name: 'Submit Account' }))

    expect(
      await screen.findByText('Remove duplicate email addresses from your submission.'),
    ).toBeInTheDocument()
    expect(accountSubmissionsMock.submitAccountRequests).toHaveBeenCalledTimes(1)
  })

  it('keeps newer history when the initial request resolves after a Realtime refresh', async () => {
    let resolveInitial: ((result: AccountSubmissionBatch[]) => void) | undefined
    accountSubmissionsMock.listAccountSubmissionBatches
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveInitial = resolve
          }),
      )
      .mockResolvedValueOnce([batch])

    renderPage()
    await act(async () => {
      accountSubmissionsMock.onChange?.()
    })

    const history = await screen.findByRole('table')
    expect(
      await within(history).findByRole('row', { name: /team_member/ }),
    ).toBeInTheDocument()
    await act(async () => {
      resolveInitial?.([])
    })
    expect(within(history).getByRole('row', { name: /team_member/ })).toBeInTheDocument()
  })

  it('revalidates history after reconnect without duplicating its initial fetch', async () => {
    renderPage()
    await screen.findByText('No account submissions have been made yet.')
    expect(accountSubmissionsMock.listAccountSubmissionBatches).toHaveBeenCalledOnce()

    accountSubmissionsMock.onStatusChange?.('connected')
    expect(accountSubmissionsMock.listAccountSubmissionBatches).toHaveBeenCalledOnce()

    accountSubmissionsMock.onStatusChange?.('reconnected')
    await waitFor(() =>
      expect(accountSubmissionsMock.listAccountSubmissionBatches).toHaveBeenCalledTimes(
        2,
      ),
    )
  })
})

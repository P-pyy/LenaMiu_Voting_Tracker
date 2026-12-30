import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { VotingAccount } from '../types/dashboard'
import { LanguageProvider } from '../contexts/LanguageContext'
import DashboardPage from './DashboardPage'
import { getAllTimeLeaderboardVoteTotals } from '../services/leaderboard'
import {
  getDailyVotingAccountActivity,
  getNextVotingAccountAvailabilityAt,
  listVotingAccountsPage,
  markVoteCompleted,
  removeVotingAccount,
  refreshDailyLineVotes,
} from '../services/votingAccounts'
import { listApprovedVoterAccounts } from '../services/voterRegistrations'

const realtimeHarness = vi.hoisted(() => ({
  onChange: null as null | (() => void),
  onStatusChange: null as
    | null
    | ((status: 'connected' | 'reconnected' | 'disconnected', error?: Error) => void),
}))

const navigationHarness = vi.hoisted(() => ({
  location: { pathname: '/dashboard' },
  navigate: vi.fn(),
}))

vi.mock('react-router-dom', () => ({
  useLocation: () => navigationHarness.location,
  useNavigate: () => navigationHarness.navigate,
}))

vi.mock('../components/dashboard/DashboardSidebar', () => ({
  default: () => <aside aria-label="Dashboard sidebar" />,
}))

vi.mock('../contexts/useAuth', () => ({
  useAuth: () => ({
    profile: null,
  }),
}))

vi.mock('../services/voterRegistrations', () => ({
  listApprovedVoterAccounts: vi.fn().mockResolvedValue([]),
  subscribeToApprovedVoterAccountChanges: vi.fn(() => vi.fn()),
}))

vi.mock('../services/leaderboard', () => ({
  getAllTimeLeaderboardVoteTotals: vi.fn(),
}))

vi.mock('../services/votingAccounts', () => ({
  getDailyVotingAccountActivity: vi.fn(),
  getNextVotingAccountAvailabilityAt: vi.fn(),
  listVotingAccountsPage: vi.fn(),
  markVoteCompleted: vi.fn(),
  removeVotingAccount: vi.fn(),
  scheduleDailyLineVoteRefresh: vi.fn(() => vi.fn()),
  scheduleDailyVotingActivityRefresh: vi.fn(() => vi.fn()),
  refreshDailyLineVotes: vi.fn().mockResolvedValue(undefined),
  subscribeToDashboardVotingAccountChanges: vi.fn(
    (
      onChange: () => void,
      onStatusChange: (
        status: 'connected' | 'reconnected' | 'disconnected',
        error?: Error,
      ) => void,
    ) => {
      realtimeHarness.onChange = onChange
      realtimeHarness.onStatusChange = onStatusChange
      return vi.fn()
    },
  ),
}))

const tboAccount: VotingAccount = {
  id: 'account-tbo',
  email: 'tbo@example.com',
  platform: 'tbo',
  review_status: 'active',
  vote_completed: false,
  notes: '',
  created_at: '2020-12-24T00:00:00.000Z',
}

const lineAccount: VotingAccount = {
  ...tboAccount,
  id: 'account-line',
  email: 'line@example.com',
  platform: 'line',
}

function mockVotingAccounts(accounts: VotingAccount[]) {
  let currentAccounts = accounts
  vi.mocked(listVotingAccountsPage).mockImplementation(
    async ({ platform, page, pageSize, searchTerm }) => {
      const platformAccounts = currentAccounts.filter(
        (account) => account.platform === platform && !account.vote_completed,
      )
      const availableAccounts = platformAccounts.filter(
        (account) => Date.parse(account.created_at) + 60 * 60 * 1_000 <= Date.now(),
      )
      const matchingAccounts = availableAccounts.filter((account) =>
        account.email.toLowerCase().includes(searchTerm?.trim().toLowerCase() ?? ''),
      )
      const offset = (page - 1) * pageSize
      return {
        accounts: matchingAccounts.slice(offset, offset + pageSize),
        totalCount: matchingAccounts.length,
        accountCount: availableAccounts.length,
        availableCount: availableAccounts.filter(
          (account) => account.review_status === 'active',
        ).length,
      }
    },
  )
  return (nextAccounts: VotingAccount[]) => {
    currentAccounts = nextAccounts
  }
}

describe('DashboardPage', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.removeItem('lenamiu-language')
    navigationHarness.location.pathname = '/dashboard'
    realtimeHarness.onChange = null
    realtimeHarness.onStatusChange = null
    mockVotingAccounts([])
    vi.mocked(getNextVotingAccountAvailabilityAt).mockResolvedValue(null)
    vi.mocked(getDailyVotingAccountActivity).mockResolvedValue({
      tboAddedToday: 0,
      tboUsedToday: 0,
      lineAddedToday: 0,
      lineUsedToday: 0,
    })
    vi.mocked(getAllTimeLeaderboardVoteTotals).mockResolvedValue({
      tbo: 0,
      line: 0,
    })
    vi.mocked(markVoteCompleted).mockResolvedValue()
    vi.mocked(refreshDailyLineVotes).mockResolvedValue()
    vi.mocked(removeVotingAccount).mockResolvedValue()
    vi.mocked(listApprovedVoterAccounts).mockResolvedValue([])
  })

  it('opens the personal voting history from the dashboard header', async () => {
    const user = userEvent.setup()
    render(<DashboardPage />)

    expect(screen.getByRole('heading', { name: 'Dashboard' })).toHaveClass('sr-only')

    await user.click(screen.getByRole('button', { name: 'History' }))

    expect(navigationHarness.navigate).toHaveBeenCalledWith('/dashboard/history')
  })

  it('does not show realtime or presence outage notices', async () => {
    render(<DashboardPage />)

    await act(async () => {
      realtimeHarness.onStatusChange?.('disconnected', new Error('offline'))
    })

    expect(screen.queryByText(/Live account updates/)).not.toBeInTheDocument()
    expect(screen.queryByText(/Live online-member updates/)).not.toBeInTheDocument()
  })

  it('offers translation language choices beside the history control', async () => {
    const user = userEvent.setup()
    render(
      <LanguageProvider>
        <DashboardPage />
      </LanguageProvider>,
    )

    const languageTrigger = screen.getByRole('button', {
      name: 'Translation language',
    })
    expect(languageTrigger.closest('.dashboard-page-heading-actions')).toBeNull()
    expect(
      screen
        .getByRole('button', { name: 'History' })
        .closest('.dashboard-page-heading-actions'),
    ).not.toBeNull()
    expect(languageTrigger).toHaveTextContent('EN')

    await user.click(languageTrigger)
    expect(screen.getByRole('option', { name: 'ภาษาไทย' })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: 'Tiếng Việt' })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: '中文（简体）' })).toBeInTheDocument()
    await user.click(screen.getByRole('option', { name: 'Tiếng Việt' }))

    expect(languageTrigger).toHaveTextContent('VI')
    expect(screen.getByRole('heading', { name: 'Bảng điều khiển' })).toBeInTheDocument()
    expect(localStorage.getItem('lenamiu-language')).toBe('vi')
    await waitFor(() => expect(listVotingAccountsPage).toHaveBeenCalledTimes(2))
    expect(refreshDailyLineVotes).toHaveBeenCalledOnce()
  })

  it('shows registered usernames in the active-members panel', async () => {
    const user = userEvent.setup()
    vi.mocked(listApprovedVoterAccounts).mockResolvedValue([
      {
        id: 'member-1',
        x_username: 'dcislwys7',
        display_name: 'Dci',
        created_at: '2026-12-24T00:00:00.000Z',
      },
      {
        id: 'admin-1',
        x_username: 'siteadmin',
        display_name: 'Site Admin',
        created_at: '2026-12-24T00:00:00.000Z',
      },
    ])

    render(<DashboardPage />)

    expect(await screen.findByText('@dcislwys7')).toBeInTheDocument()
    const activeMembers = screen.getByRole('complementary', { name: 'Active members' })
    expect(activeMembers).toBeInTheDocument()
    expect(
      within(activeMembers).getByRole('heading', { name: 'Members (2)' }),
    ).toBeInTheDocument()
    expect(within(activeMembers).getByText('@siteadmin')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Active (0)' }))

    const mobileActiveMembers = screen.getByRole('region', { name: 'Active members' })
    expect(
      within(mobileActiveMembers).getByRole('heading', { name: 'Members (2)' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Active (0)' })).toBeInTheDocument()
  })

  it('orders the offline roster by username without heartbeat timestamps', async () => {
    vi.mocked(listApprovedVoterAccounts).mockResolvedValue([
      {
        id: 'member-charlie',
        x_username: 'charlie',
        display_name: 'Member Charlie',
        created_at: '2026-12-24T00:00:00.000Z',
      },
      {
        id: 'member-alpha',
        x_username: 'alpha',
        display_name: 'Member Alpha',
        created_at: '2026-12-24T00:00:00.000Z',
      },
      {
        id: 'member-delta',
        x_username: 'delta',
        display_name: 'Member Delta',
        created_at: '2026-12-24T00:00:00.000Z',
      },
      {
        id: 'member-bravo',
        x_username: 'bravo',
        display_name: 'Member Bravo',
        created_at: '2026-12-24T00:00:00.000Z',
      },
    ])

    render(<DashboardPage />)

    const activeMembers = await screen.findByRole('complementary', {
      name: 'Active members',
    })
    expect(
      within(activeMembers)
        .getAllByText(/^@/)
        .map((member) => member.textContent),
    ).toEqual(['@alpha', '@bravo', '@charlie', '@delta'])
    expect(within(activeMembers).getAllByText('Offline')).toHaveLength(4)
  })

  it('shows available account counts, daily usage, and all-time vote totals', async () => {
    mockVotingAccounts([
      tboAccount,
      lineAccount,
      { ...lineAccount, id: 'account-line-used', vote_completed: true },
      { ...tboAccount, id: 'account-tbo-pending', review_status: 'pending' },
      { ...lineAccount, id: 'account-line-rejected', review_status: 'rejected' },
    ])
    vi.mocked(getDailyVotingAccountActivity).mockResolvedValue({
      tboAddedToday: 221,
      tboUsedToday: 53,
      lineAddedToday: 0,
      lineUsedToday: 9,
    })
    vi.mocked(getAllTimeLeaderboardVoteTotals).mockResolvedValue({
      tbo: 8487,
      line: 193,
    })

    render(<DashboardPage />)
    await screen.findByRole('table', { name: 'TBO Gmail account voting' })

    const tboSummary = screen.getByRole('article', {
      name: 'Thailand Box Office (Website)',
    })
    const lineSummary = screen.getByRole('article', { name: 'LINE (Daily Voting)' })
    expect(
      within(tboSummary).getByText('Available Accounts').nextElementSibling,
    ).toHaveTextContent('1')
    expect(
      within(tboSummary).getByText('Used Today').nextElementSibling,
    ).toHaveTextContent('53')
    expect(
      within(tboSummary).getByText('Total Votes').nextElementSibling,
    ).toHaveTextContent('8487')
    expect(
      within(lineSummary).getByText('Available Accounts').nextElementSibling,
    ).toHaveTextContent('1')
    expect(
      within(lineSummary).getByText('Used Today').nextElementSibling,
    ).toHaveTextContent('9')
    expect(
      within(lineSummary).getByText('Total Votes').nextElementSibling,
    ).toHaveTextContent('193')
  })

  it('searches TBO and LINE email addresses independently on desktop', async () => {
    const user = userEvent.setup()
    mockVotingAccounts([tboAccount, lineAccount])
    render(<DashboardPage />)

    const tboTable = await screen.findByRole('table', {
      name: 'TBO Gmail account voting',
    })
    const lineTable = screen.getByRole('table', {
      name: 'LINE Gmail account voting',
    })
    const tboList = screen.getByRole('region', {
      name: /TBO Gmail/,
    })
    const lineList = screen.getByRole('region', {
      name: /LINE Gmail/,
    })
    const tboSearch = within(tboList).getByRole('searchbox', {
      name: 'Search TBO email addresses',
    })
    const lineSearch = within(lineList).getByRole('searchbox', {
      name: 'Search LINE email addresses',
    })

    await user.type(tboSearch, 'TBO@EXAMPLE.COM')
    expect(within(tboTable).getByText('tbo@example.com')).toBeInTheDocument()
    expect(within(lineTable).getByText('line@example.com')).toBeInTheDocument()

    await user.clear(tboSearch)
    await user.type(tboSearch, 'missing')
    expect(
      await within(tboTable).findByText('No email addresses match your search.'),
    ).toBeInTheDocument()
    expect(within(lineTable).getByText('line@example.com')).toBeInTheDocument()

    await user.type(lineSearch, 'LINE@EXAMPLE.COM')
    expect(await within(lineTable).findByText('line@example.com')).toBeInTheDocument()
    expect(
      within(tboTable).getByText('No email addresses match your search.'),
    ).toBeInTheDocument()
  })

  it('keeps account rows visible when the leaderboard view cannot load', async () => {
    mockVotingAccounts([tboAccount])
    vi.mocked(getAllTimeLeaderboardVoteTotals).mockRejectedValue(
      new Error('column leaderboard_votes.vote_count does not exist'),
    )

    render(<DashboardPage />)

    expect(await screen.findByText('tbo@example.com')).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Some dashboard totals could not be loaded.',
    )
    expect(screen.queryByText(/leaderboard_votes\.vote_count/)).not.toBeInTheDocument()
    expect(screen.getAllByText('Unavailable')).toHaveLength(2)
  })

  it('shows the migration required when the daily activity function is missing', async () => {
    const error =
      'Could not find the function public.get_daily_voting_account_activity without parameters in the schema cache'
    vi.mocked(getDailyVotingAccountActivity).mockRejectedValue(new Error(error))

    render(<DashboardPage />)

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Some dashboard totals could not be loaded.',
    )
    expect(screen.queryByText(error)).not.toBeInTheDocument()
  })

  it('shows account-list skeletons while database pages are loading', async () => {
    let finishPage:
      | ((page: {
          accounts: VotingAccount[]
          totalCount: number
          accountCount: number
          availableCount: number
        }) => void)
      | undefined
    const pendingPage = new Promise<{
      accounts: VotingAccount[]
      totalCount: number
      accountCount: number
      availableCount: number
    }>((resolve) => {
      finishPage = resolve
    })
    vi.mocked(listVotingAccountsPage).mockReturnValue(pendingPage)

    const { unmount } = render(<DashboardPage />)
    expect(
      screen.getByRole('status', { name: 'Loading voting accounts…' }),
    ).toHaveAttribute('aria-busy', 'true')
    expect(document.querySelectorAll('.account-list-skeleton-row')).toHaveLength(14)
    expect(screen.queryByText('Loading voting accounts…')).not.toBeInTheDocument()

    await act(async () => {
      finishPage?.({
        accounts: [],
        totalCount: 0,
        accountCount: 0,
        availableCount: 0,
      })
    })
    unmount()
  })

  it('shows a neutral retry state instead of the raw account-query error', async () => {
    vi.mocked(listVotingAccountsPage).mockRejectedValue(
      new Error('Database request failed: connection details'),
    )

    render(<DashboardPage />)

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Unable to load voting accounts.',
    )
    expect(screen.queryByText(/connection details/)).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
  })

  it('switches the mobile dashboard selector between TBO, LINE, and active members', async () => {
    const user = userEvent.setup()
    mockVotingAccounts([tboAccount, lineAccount])

    render(<DashboardPage />)
    await screen.findByRole('table', { name: 'TBO Gmail account voting' })

    const tboTab = screen.getByRole('button', { name: 'TBO (1)' })
    const lineTab = screen.getByRole('button', { name: 'LINE (1)' })
    const activeTab = screen.getByRole('button', { name: 'Active (0)' })
    expect(tboTab).toHaveAttribute('aria-pressed', 'true')
    expect(activeTab.firstElementChild).toHaveClass('dashboard-online-dot')

    await user.click(lineTab)
    expect(lineTab).toHaveAttribute('aria-pressed', 'true')
    expect(tboTab).toHaveAttribute('aria-pressed', 'false')
    expect(listVotingAccountsPage).toHaveBeenCalledTimes(2)

    await user.click(activeTab)
    expect(activeTab).toHaveAttribute('aria-pressed', 'true')
    expect(lineTab).toHaveAttribute('aria-pressed', 'false')
    expect(listVotingAccountsPage).toHaveBeenCalledTimes(2)
    expect(
      activeTab.closest('.account-panel')?.querySelector('.mobile-active-members-panel'),
    ).not.toBeNull()
  })

  it('shows thirteen full-email accounts per desktop page by default', async () => {
    const user = userEvent.setup()
    const previousWidth = window.innerWidth
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1024 })
    mockVotingAccounts(
      Array.from({ length: 25 }, (_, index) => ({
        ...tboAccount,
        id: `account-tbo-${index}`,
        email:
          index === 0
            ? '012345678901234567890123456789012345@example.com'
            : tboAccount.email,
      })),
    )

    try {
      render(<DashboardPage />)
      let tboTable = await screen.findByRole('table', {
        name: 'TBO Gmail account voting',
      })

      expect(tboTable.querySelectorAll('tbody tr')).toHaveLength(13)
      expect(screen.getByText('Showing 1–13 of 25 records')).toBeInTheDocument()
      expect(
        within(tboTable).getByText('012345678901234567890123456789012345@example.com'),
      ).toBeInTheDocument()

      await user.click(screen.getByRole('button', { name: 'Next page' }))
      await waitFor(() =>
        expect(listVotingAccountsPage).toHaveBeenCalledWith(
          expect.objectContaining({ platform: 'tbo', page: 2 }),
        ),
      )
      expect(await screen.findByText('Showing 14–25 of 25 records')).toBeInTheDocument()
      tboTable = screen.getByRole('table', { name: 'TBO Gmail account voting' })
      expect(tboTable.querySelectorAll('tbody tr')).toHaveLength(12)
      expect(screen.getByText('Showing 14–25 of 25 records')).toBeInTheDocument()
    } finally {
      Object.defineProperty(window, 'innerWidth', {
        configurable: true,
        value: previousWidth,
      })
    }
  })

  it('shows up to twenty accounts per mobile page and filters email addresses by search', async () => {
    const user = userEvent.setup()
    const previousWidth = window.innerWidth
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 390 })
    mockVotingAccounts(
      Array.from({ length: 25 }, (_, index) => ({
        ...tboAccount,
        id: `account-tbo-${index}`,
        email:
          index === 0
            ? '012345678901234567890123456789012345@example.com'
            : `voter${index}@example.com`,
      })),
    )

    try {
      render(<DashboardPage />)
      let tboTable = await screen.findByRole('table', {
        name: 'TBO Gmail account voting',
      })

      expect(tboTable.querySelectorAll('tbody tr')).toHaveLength(20)
      expect(screen.getByText('Showing 1–20 of 25 records')).toBeInTheDocument()
      const emailAddress = tboTable.querySelector('.email-address')
      expect(emailAddress).toHaveTextContent('0123456789012345678…')
      expect(emailAddress?.textContent).toHaveLength(20)
      expect(emailAddress).toHaveAttribute(
        'title',
        '012345678901234567890123456789012345@example.com',
      )

      await user.click(screen.getByRole('button', { name: 'Next page' }))
      await waitFor(() =>
        expect(listVotingAccountsPage).toHaveBeenCalledWith(
          expect.objectContaining({ platform: 'tbo', page: 2 }),
        ),
      )
      expect(await screen.findByText('Showing 21–25 of 25 records')).toBeInTheDocument()
      tboTable = screen.getByRole('table', { name: 'TBO Gmail account voting' })
      expect(tboTable.querySelectorAll('tbody tr')).toHaveLength(5)
      expect(screen.getByText('Showing 21–25 of 25 records')).toBeInTheDocument()

      const search = screen.getByRole('searchbox', {
        name: 'Search TBO email addresses',
      })
      await user.type(search, 'voter24')

      expect(await screen.findByText('Showing 1–1 of 1 records')).toBeInTheDocument()
      tboTable = screen.getByRole('table', { name: 'TBO Gmail account voting' })
      expect(within(tboTable).getByText('voter24@example.com')).toBeInTheDocument()
      expect(tboTable.querySelectorAll('tbody tr')).toHaveLength(1)
    } finally {
      Object.defineProperty(window, 'innerWidth', {
        configurable: true,
        value: previousWidth,
      })
    }
  })

  it('refreshes daily usage and all-time totals when a realtime change arrives', async () => {
    vi.mocked(getAllTimeLeaderboardVoteTotals)
      .mockResolvedValueOnce({ tbo: 8487, line: 193 })
      .mockResolvedValue({ tbo: 8488, line: 194 })
    vi.mocked(getDailyVotingAccountActivity)
      .mockResolvedValueOnce({
        tboAddedToday: 10,
        tboUsedToday: 3,
        lineAddedToday: 2,
        lineUsedToday: 1,
      })
      .mockResolvedValue({
        tboAddedToday: 11,
        tboUsedToday: 4,
        lineAddedToday: 3,
        lineUsedToday: 2,
      })

    render(<DashboardPage />)
    await screen.findByRole('table', { name: 'TBO Gmail account voting' })
    const tboSummary = screen.getByRole('article', {
      name: 'Thailand Box Office (Website)',
    })

    await act(async () => {
      realtimeHarness.onChange?.()
    })

    await waitFor(() => {
      expect(
        within(tboSummary).getByText('Used Today').nextElementSibling,
      ).toHaveTextContent('4')
      expect(
        within(tboSummary).getByText('Total Votes').nextElementSibling,
      ).toHaveTextContent('8488')
      expect(
        within(screen.getByRole('article', { name: 'LINE (Daily Voting)' })).getByText(
          'Total Votes',
        ).nextElementSibling,
      ).toHaveTextContent('194')
    })
  })

  it('refreshes account lists without treating added LINE accounts as votes', async () => {
    render(<DashboardPage />)

    const tboTable = await screen.findByRole('table', {
      name: 'TBO Gmail account voting',
    })

    const lineTable = await screen.findByRole('table', {
      name: 'LINE Gmail account voting',
    })
    expect(
      await within(tboTable).findByText('No active accounts for this platform.'),
    ).toBeInTheDocument()
    expect(
      within(lineTable).getByText('No active accounts for this platform.'),
    ).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'TBO Gmail (0)' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'LINE Gmail (0)' })).toBeInTheDocument()
    expect(screen.queryByText('Live updates on')).not.toBeInTheDocument()

    mockVotingAccounts([
      tboAccount,
      lineAccount,
      { ...lineAccount, id: 'line-account-completed', vote_completed: true },
    ])
    await act(async () => {
      realtimeHarness.onChange?.()
    })

    expect(await within(tboTable).findByText('tbo@example.com')).toBeInTheDocument()
    expect(await within(lineTable).findByText('line@example.com')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'TBO Gmail (1)' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'LINE Gmail (1)' })).toBeInTheDocument()
    expect(
      within(screen.getByRole('article', { name: 'LINE (Daily Voting)' })).getByText(
        'Total Votes',
      ).nextElementSibling,
    ).toHaveTextContent('0')
  })

  it('keeps current dashboard data visible while realtime refreshes complete', async () => {
    mockVotingAccounts([tboAccount])
    render(<DashboardPage />)

    await screen.findByText('tbo@example.com')
    const tboSummary = screen.getByRole('article', {
      name: 'Thailand Box Office (Website)',
    })

    let finishAccounts:
      ((page: Awaited<ReturnType<typeof listVotingAccountsPage>>) => void) | undefined
    const pendingAccounts = new Promise<
      Awaited<ReturnType<typeof listVotingAccountsPage>>
    >((resolve) => {
      finishAccounts = resolve
    })
    vi.mocked(listVotingAccountsPage).mockReturnValue(pendingAccounts)

    let finishActivity:
      | ((activity: Awaited<ReturnType<typeof getDailyVotingAccountActivity>>) => void)
      | undefined
    const pendingActivity = new Promise<
      Awaited<ReturnType<typeof getDailyVotingAccountActivity>>
    >((resolve) => {
      finishActivity = resolve
    })
    vi.mocked(getDailyVotingAccountActivity).mockReturnValue(pendingActivity)

    let finishTotals:
      | ((totals: Awaited<ReturnType<typeof getAllTimeLeaderboardVoteTotals>>) => void)
      | undefined
    const pendingTotals = new Promise<
      Awaited<ReturnType<typeof getAllTimeLeaderboardVoteTotals>>
    >((resolve) => {
      finishTotals = resolve
    })
    vi.mocked(getAllTimeLeaderboardVoteTotals).mockReturnValue(pendingTotals)

    await act(async () => {
      realtimeHarness.onChange?.()
      await Promise.resolve()
    })

    expect(screen.getByText('tbo@example.com')).toBeInTheDocument()
    expect(
      screen.queryByRole('status', { name: 'Loading voting accounts…' }),
    ).not.toBeInTheDocument()
    expect(document.querySelector('.dashboard-summary-skeleton')).toBeNull()
    expect(
      within(tboSummary).getByText('Total Votes').nextElementSibling,
    ).toHaveTextContent('0')

    await act(async () => {
      finishAccounts?.({
        accounts: [],
        totalCount: 0,
        accountCount: 0,
        availableCount: 0,
      })
      finishActivity?.({
        tboAddedToday: 0,
        tboUsedToday: 0,
        lineAddedToday: 0,
        lineUsedToday: 0,
      })
      finishTotals?.({ tbo: 1, line: 0 })
    })

    await waitFor(() => {
      expect(screen.queryByText('tbo@example.com')).not.toBeInTheDocument()
      expect(
        within(tboSummary).getByText('Total Votes').nextElementSibling,
      ).toHaveTextContent('1')
    })
  })

  it('does not repeat its initial data requests when Realtime first connects', async () => {
    render(<DashboardPage />)
    await screen.findByRole('table', { name: 'TBO Gmail account voting' })

    expect(listVotingAccountsPage).toHaveBeenCalledTimes(2)
    realtimeHarness.onStatusChange?.('connected')
    expect(listVotingAccountsPage).toHaveBeenCalledTimes(2)

    realtimeHarness.onStatusChange?.('reconnected')
    await waitFor(() => expect(listVotingAccountsPage).toHaveBeenCalledTimes(4))
  })

  it('refreshes account lists when the 60-minute availability delay expires', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-30T12:00:00.000Z'))
    const availableAt = new Date(Date.now() + 30_000)
    const submittedAccount: VotingAccount = {
      ...tboAccount,
      created_at: new Date(availableAt.getTime() - 60 * 60 * 1_000).toISOString(),
    }
    mockVotingAccounts([submittedAccount])
    vi.mocked(getNextVotingAccountAvailabilityAt)
      .mockResolvedValueOnce(availableAt.toISOString())
      .mockResolvedValue(null)

    render(<DashboardPage />)
    await act(async () => {
      await Promise.resolve()
      await Promise.resolve()
      await Promise.resolve()
    })

    expect(screen.queryByText('tbo@example.com')).not.toBeInTheDocument()

    await act(async () => {
      await vi.advanceTimersByTimeAsync(30_100)
    })

    expect(screen.getByText('tbo@example.com')).toBeInTheDocument()
    expect(listVotingAccountsPage).toHaveBeenCalledTimes(4)
  })

  it('increments the TBO leaderboard total immediately after voting', async () => {
    const user = userEvent.setup()
    mockVotingAccounts([tboAccount])
    vi.mocked(getAllTimeLeaderboardVoteTotals)
      .mockResolvedValueOnce({ tbo: 8487, line: 0 })
      .mockResolvedValue({ tbo: 8488, line: 0 })
    let finishVote: (() => void) | undefined
    vi.mocked(markVoteCompleted).mockReturnValue(
      new Promise<void>((resolve) => {
        finishVote = resolve
      }),
    )

    render(<DashboardPage />)
    const tboTable = await screen.findByRole('table', {
      name: 'TBO Gmail account voting',
    })
    await screen.findByText('tbo@example.com')
    await user.click(
      within(tboTable).getByRole('button', {
        name: 'Mark TBO Gmail vote complete for tbo@example.com',
      }),
    )

    expect(within(tboTable).queryByText('tbo@example.com')).not.toBeInTheDocument()
    expect(
      within(
        screen.getByRole('article', { name: 'Thailand Box Office (Website)' }),
      ).getByText('Total Votes').nextElementSibling,
    ).toHaveTextContent('8488')
    expect(markVoteCompleted).toHaveBeenCalledWith('account-tbo')

    await act(async () => {
      finishVote?.()
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
  })

  it('hides a completed LINE account from the available list', async () => {
    const user = userEvent.setup()
    vi.mocked(getAllTimeLeaderboardVoteTotals)
      .mockResolvedValueOnce({ tbo: 0, line: 193 })
      .mockResolvedValue({ tbo: 0, line: 194 })
    let finishVote: (() => void) | undefined
    vi.mocked(markVoteCompleted).mockReturnValue(
      new Promise<void>((resolve) => {
        finishVote = resolve
      }),
    )
    const setMockAccounts = mockVotingAccounts([lineAccount])
    vi.mocked(markVoteCompleted).mockImplementation(async () => {
      setMockAccounts([{ ...lineAccount, vote_completed: true }])
    })

    render(<DashboardPage />)
    const lineTable = await screen.findByRole('table', {
      name: 'LINE Gmail account voting',
    })
    await screen.findByText('line@example.com')
    await user.click(
      within(lineTable).getByRole('button', {
        name: 'Mark LINE Gmail vote complete for line@example.com',
      }),
    )

    expect(within(lineTable).queryByText('line@example.com')).not.toBeInTheDocument()
    expect(markVoteCompleted).toHaveBeenCalledWith('account-line')
    expect(
      await within(lineTable).findByText('No active accounts for this platform.'),
    ).toBeInTheDocument()
    expect(
      within(screen.getByRole('article', { name: 'LINE (Daily Voting)' })).getByText(
        'Total Votes',
      ).nextElementSibling,
    ).toHaveTextContent('194')

    await act(async () => {
      finishVote?.()
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
  })

  it('removes an account from the dashboard after submitting its reason', async () => {
    const user = userEvent.setup()
    const setMockAccounts = mockVotingAccounts([lineAccount])
    vi.mocked(removeVotingAccount).mockImplementation(async () => {
      setMockAccounts([])
    })

    render(<DashboardPage />)
    const lineTable = await screen.findByRole('table', {
      name: 'LINE Gmail account voting',
    })
    await user.click(
      within(lineTable).getByRole('button', {
        name: 'Remove LINE Gmail account line@example.com',
      }),
    )
    const dialog = screen.getByRole('dialog', { name: 'Remove LINE account?' })
    await user.click(within(dialog).getByRole('option', { name: 'Wrong password' }))
    await user.click(within(dialog).getByRole('button', { name: 'Remove' }))

    await waitFor(() => {
      expect(removeVotingAccount).toHaveBeenCalledWith('account-line', 'wrong_password')
    })
    expect(
      await within(lineTable).findByText('No active accounts for this platform.'),
    ).toBeInTheDocument()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})

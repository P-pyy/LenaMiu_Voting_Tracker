import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { VotingAccount } from '../types/dashboard'
import DashboardPage from './DashboardPage'
import { getAllTimeLeaderboardVoteTotals } from '../services/leaderboard'
import {
  getDailyVotingAccountActivity,
  listVotingAccounts,
  markVoteCompleted,
} from '../services/votingAccounts'
import { listApprovedVoterAccounts } from '../services/voterRegistrations'

const realtimeHarness = vi.hoisted(() => ({
  onChange: null as null | (() => void),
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
  touchMemberPresence: vi.fn().mockResolvedValue(undefined),
}))

vi.mock('../services/leaderboard', () => ({
  getAllTimeLeaderboardVoteTotals: vi.fn(),
}))

vi.mock('../services/votingAccounts', () => ({
  getDailyVotingAccountActivity: vi.fn(),
  listVotingAccounts: vi.fn(),
  markVoteCompleted: vi.fn(),
  scheduleDailyLineVoteRefresh: vi.fn(() => vi.fn()),
  scheduleDailyVotingActivityRefresh: vi.fn(() => vi.fn()),
  subscribeToVotingAccountChanges: vi.fn((onChange: () => void) => {
    realtimeHarness.onChange = onChange
    return vi.fn()
  }),
}))

const tboAccount: VotingAccount = {
  id: 'account-tbo',
  email: 'tbo@example.com',
  platform: 'tbo',
  review_status: 'active',
  vote_completed: false,
  notes: '',
  created_at: '2026-12-24T00:00:00.000Z',
}

const lineAccount: VotingAccount = {
  ...tboAccount,
  id: 'account-line',
  email: 'line@example.com',
  platform: 'line',
}

describe('DashboardPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    realtimeHarness.onChange = null
    vi.mocked(listVotingAccounts).mockResolvedValue([])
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
    vi.mocked(listApprovedVoterAccounts).mockResolvedValue([])
  })

  it('shows registered usernames in the active-members panel', async () => {
    vi.mocked(listApprovedVoterAccounts).mockResolvedValue([
      {
        id: 'member-1',
        x_username: 'dcislwys7',
        display_name: 'Dci',
        created_at: '2026-12-24T00:00:00.000Z',
        last_seen_at: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(),
      },
    ])

    render(<DashboardPage />)

    expect(await screen.findByText('@dcislwys7')).toBeInTheDocument()
    expect(
      screen.getByRole('complementary', { name: 'Active members' }),
    ).toBeInTheDocument()
  })

  it('shows daily activity and all-time TBO and LINE leaderboard totals', async () => {
    vi.mocked(listVotingAccounts).mockResolvedValue([
      tboAccount,
      lineAccount,
      { ...lineAccount, id: 'account-line-used', vote_completed: true },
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
      within(tboSummary).getByText('Added Today').nextElementSibling,
    ).toHaveTextContent('221')
    expect(
      within(tboSummary).getByText('Used Today').nextElementSibling,
    ).toHaveTextContent('53')
    expect(
      within(tboSummary).getByText('Total Votes').nextElementSibling,
    ).toHaveTextContent('8487')
    expect(
      within(lineSummary).getByText('Added Today').nextElementSibling,
    ).toHaveTextContent('0')
    expect(
      within(lineSummary).getByText('Used Today').nextElementSibling,
    ).toHaveTextContent('9')
    expect(
      within(lineSummary).getByText('Total Votes').nextElementSibling,
    ).toHaveTextContent('193')
  })

  it('refreshes daily platform activity when a realtime change arrives', async () => {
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
    expect(
      within(tboSummary).getByText('Added Today').nextElementSibling,
    ).toHaveTextContent('10')

    await act(async () => {
      realtimeHarness.onChange?.()
    })

    await waitFor(() => {
      expect(
        within(tboSummary).getByText('Added Today').nextElementSibling,
      ).toHaveTextContent('11')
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
    expect(screen.queryByText('Live updates on')).not.toBeInTheDocument()

    vi.mocked(listVotingAccounts).mockResolvedValue([tboAccount, lineAccount])
    await act(async () => {
      realtimeHarness.onChange?.()
    })

    expect(await within(tboTable).findByText('tbo@example.com')).toBeInTheDocument()
    expect(await within(lineTable).findByText('line@example.com')).toBeInTheDocument()
    expect(
      within(screen.getByRole('article', { name: 'LINE (Daily Voting)' })).getByText(
        'Total Votes',
      ).nextElementSibling,
    ).toHaveTextContent('0')
  })

  it('increments the TBO leaderboard total immediately after voting', async () => {
    const user = userEvent.setup()
    vi.mocked(listVotingAccounts)
      .mockResolvedValueOnce([tboAccount])
      .mockResolvedValue([])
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
    vi.mocked(listVotingAccounts)
      .mockResolvedValueOnce([lineAccount])
      .mockResolvedValue([
        {
          ...lineAccount,
          vote_completed: true,
        },
      ])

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
})

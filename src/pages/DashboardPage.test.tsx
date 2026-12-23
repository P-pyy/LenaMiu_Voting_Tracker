import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { VotingAccount } from '../types/dashboard'
import DashboardPage from './DashboardPage'
import { getAllTimeTboLeaderboardVotes } from '../services/leaderboard'
import {
  getActiveLineAccountTotal,
  getDailyVotingAccountActivity,
  listVotingAccounts,
  markVoteCompleted,
} from '../services/votingAccounts'

const realtimeHarness = vi.hoisted(() => ({
  onChange: null as null | (() => void),
}))

vi.mock('../components/dashboard/DashboardSidebar', () => ({
  default: () => <aside aria-label="Dashboard sidebar" />,
}))

vi.mock('../services/leaderboard', () => ({
  getAllTimeTboLeaderboardVotes: vi.fn(),
}))

vi.mock('../services/votingAccounts', () => ({
  getActiveLineAccountTotal: vi.fn(),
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
    vi.mocked(getActiveLineAccountTotal).mockResolvedValue(0)
    vi.mocked(getAllTimeTboLeaderboardVotes).mockResolvedValue(0)
    vi.mocked(markVoteCompleted).mockResolvedValue()
  })

  it('shows daily activity, the TBO leaderboard total, and LINE account total', async () => {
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
    vi.mocked(getActiveLineAccountTotal).mockResolvedValue(2)
    vi.mocked(getAllTimeTboLeaderboardVotes).mockResolvedValue(8487)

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
    expect(within(tboSummary).getByText('Total').nextElementSibling).toHaveTextContent(
      '8487',
    )
    expect(
      within(lineSummary).getByText('Added Today').nextElementSibling,
    ).toHaveTextContent('0')
    expect(
      within(lineSummary).getByText('Used Today').nextElementSibling,
    ).toHaveTextContent('9')
    expect(within(lineSummary).getByText('Total').nextElementSibling).toHaveTextContent(
      '2',
    )
  })

  it('refreshes daily platform activity when a realtime change arrives', async () => {
    vi.mocked(getAllTimeTboLeaderboardVotes)
      .mockResolvedValueOnce(8487)
      .mockResolvedValue(8488)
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
      expect(within(tboSummary).getByText('Total').nextElementSibling).toHaveTextContent(
        '8488',
      )
    })
  })

  it('refreshes account lists and the LINE total when accounts change in Realtime', async () => {
    vi.mocked(getActiveLineAccountTotal).mockResolvedValueOnce(0).mockResolvedValue(1)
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
        'Total',
      ).nextElementSibling,
    ).toHaveTextContent('1')
  })

  it('increments the TBO leaderboard total immediately after voting', async () => {
    const user = userEvent.setup()
    vi.mocked(listVotingAccounts)
      .mockResolvedValueOnce([tboAccount])
      .mockResolvedValue([])
    vi.mocked(getAllTimeTboLeaderboardVotes)
      .mockResolvedValueOnce(8487)
      .mockResolvedValue(8488)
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
      ).getByText('Total').nextElementSibling,
    ).toHaveTextContent('8488')
    expect(markVoteCompleted).toHaveBeenCalledWith('account-tbo')

    await act(async () => {
      finishVote?.()
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
  })

  it('hides a completed LINE account from the available list', async () => {
    const user = userEvent.setup()
    vi.mocked(getActiveLineAccountTotal).mockResolvedValue(1)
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
        'Total',
      ).nextElementSibling,
    ).toHaveTextContent('1')
  })
})

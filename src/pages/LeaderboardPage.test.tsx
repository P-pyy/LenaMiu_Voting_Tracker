import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  listLeaderboardSubmissionBaselines,
  listLeaderboardVoteBaselines,
  listLeaderboardSubmissions,
  listLeaderboardVotes,
  type LeaderboardVote,
} from '../services/leaderboard'
import LeaderboardPage from './LeaderboardPage'

const realtimeHarness = vi.hoisted(() => ({
  onChange: null as (() => void) | null,
  onStatusChange: null as
    ((status: 'connected' | 'disconnected', error?: Error) => void) | null,
}))

vi.mock('../components/dashboard/DashboardSidebar', () => ({
  default: () => <aside aria-label="Dashboard sidebar" />,
}))

vi.mock('../services/leaderboard', () => ({
  listLeaderboardSubmissionBaselines: vi.fn(),
  listLeaderboardVoteBaselines: vi.fn(),
  listLeaderboardSubmissions: vi.fn(),
  listLeaderboardVotes: vi.fn(),
  subscribeToLeaderboardChanges: vi.fn(
    (
      onChange: () => void,
      onStatusChange: (status: 'connected' | 'disconnected', error?: Error) => void,
    ) => {
      realtimeHarness.onChange = onChange
      realtimeHarness.onStatusChange = onStatusChange
      return vi.fn()
    },
  ),
}))

describe('LeaderboardPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    realtimeHarness.onChange = null
    realtimeHarness.onStatusChange = null
    const submittedAt = new Date().toISOString()
    vi.mocked(listLeaderboardVoteBaselines).mockResolvedValue([])
    vi.mocked(listLeaderboardSubmissionBaselines).mockResolvedValue([])
    vi.mocked(listLeaderboardVotes).mockResolvedValue([])
    vi.mocked(listLeaderboardSubmissions).mockResolvedValue([
      {
        account_id: 'submission-1',
        member_id: 'member-1',
        member_name: 'first_member',
        submitted_at: submittedAt,
        platform: 'tbo',
      },
      {
        account_id: 'submission-2',
        member_id: 'member-1',
        member_name: 'first_member',
        submitted_at: submittedAt,
        platform: 'line',
      },
    ])
  })

  it('shows per-member account submissions and can rank by that total', async () => {
    const user = userEvent.setup()
    render(<LeaderboardPage />)

    await user.selectOptions(
      await screen.findByLabelText('Ranking time period'),
      'All Time',
    )
    await user.click(screen.getByRole('button', { name: 'Accounts Submitted' }))

    const table = screen.getByRole('table')
    const row = within(table).getByRole('row', { name: /@first_member/ })
    expect(within(row).getByText('2')).toBeInTheDocument()
    expect(screen.getByText('2 accounts submitted')).toBeInTheDocument()
  })

  it('keeps the overall vote total without a duplicate email-votes metric', async () => {
    render(<LeaderboardPage />)

    const table = await screen.findByRole('table')
    expect(screen.queryByRole('button', { name: 'Email Votes' })).not.toBeInTheDocument()
    expect(
      within(table).queryByRole('columnheader', { name: 'Email Votes' }),
    ).not.toBeInTheDocument()
    expect(
      within(table).getByRole('columnheader', { name: 'Total Votes' }),
    ).toBeInTheDocument()
  })

  it('displays imported leaderboard totals even when their vote dates are unknown', async () => {
    vi.mocked(listLeaderboardVoteBaselines).mockResolvedValue([
      { x_username: 'legacy_leader', tbo_votes: 4105, line_votes: 64 },
    ])

    render(<LeaderboardPage />)

    expect(await screen.findByText('4,169 votes')).toBeInTheDocument()
    expect(screen.getAllByText('@legacy_leader')).not.toHaveLength(0)
  })

  it('refreshes the rankings when a vote changes in Realtime', async () => {
    const newVote: LeaderboardVote = {
      member_id: 'member-1',
      member_name: 'first_member',
      account_id: 'account-1',
      email: null,
      platform: 'tbo',
      completed_at: new Date().toISOString(),
    }
    vi.mocked(listLeaderboardVotes).mockResolvedValueOnce([]).mockResolvedValue([newVote])

    render(<LeaderboardPage />)
    await screen.findByRole('table')
    expect(screen.getByText('0 votes')).toBeInTheDocument()

    await act(async () => {
      realtimeHarness.onChange?.()
    })

    expect(await screen.findByText('1 vote')).toBeInTheDocument()
  })
})

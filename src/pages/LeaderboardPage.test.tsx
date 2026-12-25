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

  it('orders web metric columns by selection and preserves the overall layout', async () => {
    const user = userEvent.setup()
    const submittedAt = new Date().toISOString()
    const tboVote: LeaderboardVote = {
      member_id: 'member-1',
      member_name: 'first_member',
      account_id: 'account-1',
      email: null,
      platform: 'tbo',
      completed_at: submittedAt,
    }
    vi.mocked(listLeaderboardVotes).mockResolvedValue([
      tboVote,
      { ...tboVote, account_id: 'account-2' },
      { ...tboVote, account_id: 'account-3', platform: 'line' },
    ])
    render(<LeaderboardPage />)

    const table = await screen.findByRole('table')
    const row = within(table).getByRole('row', { name: /@first_member/ })
    const expectColumns = (headers: string[], values: string[]) => {
      expect(
        within(table)
          .getAllByRole('columnheader')
          .map((header) => header.textContent?.trim()),
      ).toEqual(['Rank', 'Member Name', ...headers])
      expect(
        within(row)
          .getAllByRole('cell')
          .map((cell) => cell.textContent?.trim()),
      ).toEqual(values)
    }

    expectColumns(
      ['Total Votes', 'Accounts Submitted', 'TBO Votes', 'LINE Votes'],
      ['1', '@first_member', '3', '2', '2', '1'],
    )

    const selectedLayouts = [
      {
        label: 'TBO Votes',
        headers: ['TBO Votes', 'LINE Votes', 'Accounts Submitted'],
        values: ['1', '@first_member', '2', '1', '2'],
      },
      {
        label: 'LINE Votes',
        headers: ['LINE Votes', 'TBO Votes', 'Accounts Submitted'],
        values: ['1', '@first_member', '1', '2', '2'],
      },
      {
        label: 'Accounts Submitted',
        headers: ['Accounts Submitted', 'TBO Votes', 'LINE Votes'],
        values: ['1', '@first_member', '2', '2', '1'],
      },
    ]

    for (const { label, headers, values } of selectedLayouts) {
      const metricButton = screen.getByRole('button', { name: label })
      await user.click(metricButton)
      expect(metricButton).toHaveAttribute('aria-pressed', 'true')
      expectColumns(headers, values)
    }
  })

  it('keeps the rank number and profile icon in each web leaderboard row', async () => {
    render(<LeaderboardPage />)

    const table = await screen.findByRole('table')
    const row = within(table).getByRole('row', { name: /@first_member/ })

    expect(within(table).getByRole('columnheader', { name: 'Rank' })).toBeInTheDocument()
    expect(within(row).getByText('1')).toBeInTheDocument()
    expect(row.querySelector('.leaderboard-row-avatar')).toBeInTheDocument()
  })

  it('renders compact vote and account totals for mobile leaderboard rows', async () => {
    render(<LeaderboardPage />)

    const mobileRankings = await screen.findByRole('list', {
      name: 'Leaderboard rankings by Overall',
    })
    const mobileRow = within(mobileRankings).getByRole('listitem')

    expect(within(mobileRow).getByLabelText('Rank 1')).toBeInTheDocument()
    expect(within(mobileRow).getByText('@first_member')).toBeInTheDocument()
    expect(within(mobileRow).getByLabelText('0 votes')).toBeInTheDocument()
    expect(within(mobileRow).getByText('TBO 0')).toBeInTheDocument()
    expect(within(mobileRow).getByText('LINE 0')).toBeInTheDocument()
    expect(within(mobileRow).getByText('Accs Submitted 2')).toBeInTheDocument()
  })

  it('updates mobile row totals when a different leaderboard metric is selected', async () => {
    const user = userEvent.setup()
    const submittedAt = new Date().toISOString()
    const vote: LeaderboardVote = {
      member_id: 'member-1',
      member_name: 'first_member',
      account_id: 'account-1',
      email: null,
      platform: 'tbo',
      completed_at: submittedAt,
    }
    vi.mocked(listLeaderboardVotes).mockResolvedValue([
      vote,
      { ...vote, account_id: 'account-2' },
      { ...vote, account_id: 'account-3', platform: 'line' },
    ])
    render(<LeaderboardPage />)

    const mobileRankings = await screen.findByRole('list', {
      name: 'Leaderboard rankings by Overall',
    })
    const mobileRow = within(mobileRankings).getByRole('listitem')
    expect(await within(mobileRow).findByLabelText('3 votes')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'TBO Votes' }))
    expect(await within(mobileRow).findByLabelText('2 votes')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'LINE Votes' }))
    expect(await within(mobileRow).findByLabelText('1 vote')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Accounts Submitted' }))
    expect(
      await within(mobileRow).findByLabelText('2 accounts submitted'),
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

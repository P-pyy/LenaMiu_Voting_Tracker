import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  getAllTimeLeaderboardVoteTotals,
  listLeaderboardVotes,
  listLeaderboardSubmissions,
  listLeaderboardVoteBaselines,
} from './leaderboard'

const supabaseMock = vi.hoisted(() => ({
  from: vi.fn(),
  rpc: vi.fn(),
  select: vi.fn(),
  order: vi.fn(),
  range: vi.fn(),
}))

vi.mock('../lib/supabase', () => ({
  supabase: {
    from: supabaseMock.from,
    rpc: supabaseMock.rpc,
  },
}))

describe('listLeaderboardSubmissions', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('loads submitter and timestamp data without selecting account emails', async () => {
    const submissions = [
      {
        account_id: 'account-1',
        member_id: 'member-1',
        member_name: 'first_member',
        submitted_at: '2026-06-12T10:00:00.000Z',
        platform: 'tbo',
      },
      {
        account_id: null,
        member_id: null,
        member_name: 'unknown_member',
        submitted_at: '2026-06-12T11:00:00.000Z',
        platform: 'line',
      },
    ]
    const query = {
      select: supabaseMock.select,
      order: supabaseMock.order,
      range: supabaseMock.range,
    }
    supabaseMock.from.mockReturnValue(query)
    supabaseMock.select.mockReturnValue(query)
    supabaseMock.order.mockReturnValue(query)
    supabaseMock.range.mockResolvedValue({ data: submissions, error: null })

    await expect(listLeaderboardSubmissions()).resolves.toEqual([submissions[0]])
    expect(supabaseMock.from).toHaveBeenCalledWith('leaderboard_submissions')
    expect(supabaseMock.select).toHaveBeenCalledWith(
      'member_id, member_name, submitted_at, platform, account_id',
    )
  })
})

describe('listLeaderboardVotes', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('attaches voter roles from profiles for the admin history labels', async () => {
    const votes = [
      {
        member_id: 'member-1',
        member_name: 'first_member',
        account_id: 'account-1',
        email: 'first@example.com',
        platform: 'tbo',
        completed_at: '2026-06-12T10:00:00.000Z',
      },
    ]
    const historyRange = vi.fn().mockResolvedValue({ data: votes, error: null })
    const historyOrder = vi.fn()
    const historySelect = vi.fn()
    const historyQuery = {
      select: historySelect,
      order: historyOrder,
      range: historyRange,
    }
    historySelect.mockReturnValue(historyQuery)
    historyOrder.mockReturnValue(historyQuery)

    const profileRows = [{ id: 'member-1', role: 'admin' }]
    const profilesSelect = vi.fn().mockResolvedValue({ data: profileRows, error: null })
    const profilesQuery = { select: profilesSelect }
    supabaseMock.from.mockImplementation((table: string) =>
      table === 'admin_leaderboard_votes' ? historyQuery : profilesQuery,
    )

    await expect(listLeaderboardVotes()).resolves.toEqual([
      { ...votes[0], member_role: 'admin' },
    ])
    expect(supabaseMock.from).toHaveBeenCalledWith('admin_leaderboard_votes')
    expect(supabaseMock.from).toHaveBeenCalledWith('profiles')
    expect(profilesSelect).toHaveBeenCalledWith('id, role')
  })
})

describe('listLeaderboardVoteBaselines', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('loads imported vote totals by username', async () => {
    const baselines = [{ x_username: 'legacy_member', tbo_votes: 4105, line_votes: 64 }]
    const query = {
      select: supabaseMock.select,
      order: supabaseMock.order,
    }
    supabaseMock.from.mockReturnValue(query)
    supabaseMock.select.mockReturnValue(query)
    supabaseMock.order.mockResolvedValue({ data: baselines, error: null })

    await expect(listLeaderboardVoteBaselines()).resolves.toEqual(baselines)
    expect(supabaseMock.from).toHaveBeenCalledWith('leaderboard_vote_baselines')
    expect(supabaseMock.select).toHaveBeenCalledWith('x_username, tbo_votes, line_votes')
  })
})

describe('getAllTimeLeaderboardVoteTotals', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('combines live TBO and LINE votes with imported leaderboard baselines', async () => {
    supabaseMock.rpc.mockResolvedValue({
      data: [{ tbo: 4122, line: 70 }],
      error: null,
    })

    await expect(getAllTimeLeaderboardVoteTotals()).resolves.toEqual({
      tbo: 4122,
      line: 70,
    })
    expect(supabaseMock.rpc).toHaveBeenCalledWith('get_all_time_leaderboard_vote_totals')
  })

  it('surfaces missing results from the aggregate totals function', async () => {
    supabaseMock.rpc.mockResolvedValue({ data: [], error: null })

    await expect(getAllTimeLeaderboardVoteTotals()).rejects.toThrow(
      'Unable to load all-time leaderboard vote totals.',
    )
  })
})

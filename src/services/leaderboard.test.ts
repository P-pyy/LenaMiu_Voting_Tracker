import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  getAllTimeLeaderboardVoteTotals,
  listLeaderboardVotes,
  listLeaderboardSubmissions,
  listLeaderboardVoteActivity,
  listLeaderboardVoteBaselines,
} from './leaderboard'

const supabaseMock = vi.hoisted(() => ({
  from: vi.fn(),
  rpc: vi.fn(),
  select: vi.fn(),
  order: vi.fn(),
  range: vi.fn(),
  eq: vi.fn(),
  ilike: vi.fn(),
  gte: vi.fn(),
  lt: vi.fn(),
  in: vi.fn(),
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
        member_id: 'member-1',
        member_name: 'first_member',
        submitted_at: '2026-06-12T10:00:00.000Z',
        platform: 'tbo',
      },
      {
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
      gte: supabaseMock.gte,
      lte: supabaseMock.lt,
    }
    supabaseMock.from.mockReturnValue(query)
    supabaseMock.select.mockReturnValue(query)
    supabaseMock.order.mockReturnValue(query)
    supabaseMock.range.mockResolvedValue({ data: submissions, error: null })

    await expect(listLeaderboardSubmissions()).resolves.toEqual([submissions[0]])
    expect(supabaseMock.from).toHaveBeenCalledWith('leaderboard_submissions')
    expect(supabaseMock.select).toHaveBeenCalledWith(
      'member_id, member_name, submitted_at, platform',
    )
  })

  it('filters leaderboard submissions by the selected date range', async () => {
    const submissions = [
      {
        member_id: 'member-1',
        member_name: 'first_member',
        submitted_at: '2026-06-12T10:00:00.000Z',
        platform: 'tbo',
      },
    ]
    const query = {
      select: vi.fn(),
      order: vi.fn(),
      range: vi.fn().mockResolvedValue({ data: submissions, error: null }),
      gte: vi.fn(),
      lte: vi.fn(),
    }
    query.select.mockReturnValue(query)
    query.order.mockReturnValue(query)
    query.gte.mockReturnValue(query)
    query.lte.mockReturnValue(query)
    supabaseMock.from.mockReturnValue(query)

    await expect(
      listLeaderboardSubmissions({
        start: '2026-06-01T00:00:00.000Z',
        end: '2026-06-12T10:00:00.000Z',
      }),
    ).resolves.toEqual(submissions)
    expect(query.gte).toHaveBeenCalledWith('submitted_at', '2026-06-01T00:00:00.000Z')
    expect(query.lte).toHaveBeenCalledWith('submitted_at', '2026-06-12T10:00:00.000Z')
    expect(query.range).toHaveBeenCalledWith(0, 499)
  })
})

describe('listLeaderboardVoteActivity', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('requests only the selected period with stable pagination ordering', async () => {
    const activity = [
      {
        member_id: 'member-1',
        member_name: 'first_member',
        platform: 'tbo',
        completed_at: '2026-06-12T10:00:00.000Z',
        vote_count: 4,
      },
    ]
    const query = {
      select: vi.fn(),
      order: vi.fn(),
      gte: vi.fn(),
      lte: vi.fn(),
      range: vi.fn().mockResolvedValue({ data: activity, error: null }),
    }
    query.select.mockReturnValue(query)
    query.order.mockReturnValue(query)
    query.gte.mockReturnValue(query)
    query.lte.mockReturnValue(query)
    supabaseMock.from.mockReturnValue(query)

    await expect(
      listLeaderboardVoteActivity({
        start: '2026-06-01T00:00:00.000Z',
        end: '2026-06-12T10:00:00.000Z',
      }),
    ).resolves.toEqual(activity)
    expect(query.select).toHaveBeenCalledWith(
      'member_id, member_name, platform, completed_at, vote_count',
    )
    expect(query.order).toHaveBeenCalledWith('platform', { ascending: true })
    expect(query.gte).toHaveBeenCalledWith('completed_at', '2026-06-01T00:00:00.000Z')
    expect(query.lte).toHaveBeenCalledWith('completed_at', '2026-06-12T10:00:00.000Z')
    expect(query.range).toHaveBeenCalledWith(0, 499)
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
    const historyRange = vi.fn().mockResolvedValue({
      data: votes,
      count: votes.length,
      error: null,
    })
    const historyOrder = vi.fn()
    const historySelect = vi.fn()
    const historyEq = vi.fn()
    const historyIlike = vi.fn()
    const historyQuery = {
      select: historySelect,
      order: historyOrder,
      eq: historyEq,
      ilike: historyIlike,
      range: historyRange,
    }
    historySelect.mockReturnValue(historyQuery)
    historyOrder.mockReturnValue(historyQuery)
    historyEq.mockReturnValue(historyQuery)
    historyIlike.mockReturnValue(historyQuery)

    const profileRows = [{ id: 'member-1', role: 'admin' }]
    const profilesSelect = vi.fn()
    const profilesIn = vi.fn().mockResolvedValue({ data: profileRows, error: null })
    const profilesQuery = { select: profilesSelect, in: profilesIn }
    profilesSelect.mockReturnValue(profilesQuery)
    supabaseMock.from.mockImplementation((table: string) =>
      table === 'admin_leaderboard_votes' ? historyQuery : profilesQuery,
    )

    await expect(listLeaderboardVotes({ page: 1, pageSize: 25 })).resolves.toEqual({
      votes: [{ ...votes[0], member_role: 'admin' }],
      totalCount: 1,
      recordCount: 1,
    })
    expect(supabaseMock.from).toHaveBeenCalledWith('admin_leaderboard_votes')
    expect(supabaseMock.from).toHaveBeenCalledWith('profiles')
    expect(profilesSelect).toHaveBeenCalledWith('id, role')
    expect(profilesIn).toHaveBeenCalledWith('id', ['member-1'])
  })

  it('filters and paginates admin history on the server', async () => {
    const votes = [
      {
        member_id: 'member-1',
        member_name: 'Alice_%',
        account_id: 'account-26',
        email: 'alice@example.com',
        platform: 'line',
        completed_at: '2026-12-25T12:00:00.000Z',
      },
    ]
    const historyQuery = {
      select: vi.fn(),
      order: vi.fn(),
      ilike: vi.fn(),
      eq: vi.fn(),
      gte: vi.fn(),
      lt: vi.fn(),
      range: vi.fn().mockResolvedValue({ data: votes, count: 1, error: null }),
    }
    historyQuery.select.mockReturnValue(historyQuery)
    historyQuery.order.mockReturnValue(historyQuery)
    historyQuery.ilike.mockReturnValue(historyQuery)
    historyQuery.eq.mockReturnValue(historyQuery)
    historyQuery.gte.mockReturnValue(historyQuery)
    historyQuery.lt.mockReturnValue(historyQuery)
    const countQuery = {
      select: vi.fn().mockResolvedValue({ count: 93, error: null }),
    }
    const profiles = [{ id: 'member-1', role: 'voter' }]
    const profileQuery = {
      select: vi.fn(),
      in: vi.fn().mockResolvedValue({ data: profiles, error: null }),
    }
    profileQuery.select.mockReturnValue(profileQuery)
    supabaseMock.from
      .mockReturnValueOnce(historyQuery)
      .mockReturnValueOnce(countQuery)
      .mockReturnValueOnce(profileQuery)

    await expect(
      listLeaderboardVotes({
        page: 2,
        pageSize: 25,
        memberSearch: '@Alice_%',
        date: '2026-12-25',
        platform: 'line',
      }),
    ).resolves.toEqual({
      votes: [{ ...votes[0], member_role: 'voter' }],
      totalCount: 1,
      recordCount: 93,
    })
    expect(historyQuery.ilike).toHaveBeenCalledWith('member_name', '%Alice\\_\\%%')
    expect(historyQuery.eq).toHaveBeenCalledWith('platform', 'line')
    expect(historyQuery.gte).toHaveBeenCalledWith(
      'completed_at',
      '2026-12-24T16:00:00.000Z',
    )
    expect(historyQuery.lt).toHaveBeenCalledWith(
      'completed_at',
      '2026-12-25T16:00:00.000Z',
    )
    expect(historyQuery.range).toHaveBeenCalledWith(25, 49)
    expect(countQuery.select).toHaveBeenCalledWith('account_id', {
      count: 'exact',
      head: true,
    })
    expect(profileQuery.in).toHaveBeenCalledWith('id', ['member-1'])
  })

  it('rejects impossible dates before querying history', async () => {
    await expect(
      listLeaderboardVotes({ page: 1, pageSize: 25, date: '2026-02-31' }),
    ).rejects.toThrow('Vote history date is invalid.')
    expect(supabaseMock.from).not.toHaveBeenCalled()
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

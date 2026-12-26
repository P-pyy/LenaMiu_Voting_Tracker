import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  getDailyVotingAccountActivity,
  getVotingAccountSummary,
  listRemovedVotingAccounts,
  listVotingAccounts,
  scheduleDailyVotingActivityRefresh,
  scheduleDailyLineVoteRefresh,
  subscribeToVotingAccountChanges,
  submitVotingAccounts,
  removeVotingAccount,
} from './votingAccounts'
import { subscribeToRealtimeChanges } from './realtime'

const realtimeMock = vi.hoisted(() => ({
  subscribeToRealtimeChanges: vi.fn(() => vi.fn()),
}))

const supabaseMock = vi.hoisted(() => ({
  eq: vi.fn(),
  from: vi.fn(),
  insert: vi.fn(),
  rpc: vi.fn(),
  select: vi.fn(),
}))

vi.mock('../lib/supabase', () => ({
  supabase: {
    from: supabaseMock.from,
    rpc: supabaseMock.rpc,
  },
}))

vi.mock('./realtime', () => ({
  subscribeToRealtimeChanges: realtimeMock.subscribeToRealtimeChanges,
}))

describe('votingAccounts', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  beforeEach(() => {
    vi.clearAllMocks()
    supabaseMock.from.mockReturnValue({ insert: supabaseMock.insert })
    supabaseMock.insert.mockResolvedValue({ error: null })
    supabaseMock.rpc.mockResolvedValue({ error: null })
  })

  it('stores newly submitted accounts as active database records', async () => {
    await submitVotingAccounts(
      ['tbo@example.com', 'line@example.com'],
      'tbo',
      'new voting accounts',
    )

    expect(supabaseMock.from).toHaveBeenCalledWith('voting_accounts')
    expect(supabaseMock.insert).toHaveBeenCalledWith([
      {
        email: 'tbo@example.com',
        platform: 'tbo',
        notes: 'new voting accounts',
        review_status: 'active',
      },
      {
        email: 'line@example.com',
        platform: 'tbo',
        notes: 'new voting accounts',
        review_status: 'active',
      },
    ])
  })

  it('refreshes daily LINE vote availability before listing accounts', async () => {
    const order = vi.fn().mockResolvedValue({ data: [], error: null })
    const select = vi.fn().mockReturnValue({ order })
    supabaseMock.from.mockReturnValue({ select })

    await listVotingAccounts()

    expect(supabaseMock.rpc).toHaveBeenCalledWith('refresh_daily_line_votes')
    expect(supabaseMock.from).toHaveBeenCalledWith('voting_accounts')
    expect(order).toHaveBeenCalledWith('created_at', { ascending: false })
  })

  it('gets all dashboard totals from persistent counts and exact database counts', async () => {
    const totals = {
      total_accounts: 851,
      tbo_votes_completed: 132,
      tbo_accounts_submitted: 841,
      line_accounts_submitted: 10,
    }
    const totalsQuery = {
      select: vi.fn(),
      eq: vi.fn(),
      single: vi.fn().mockResolvedValue({ data: totals, error: null }),
    }
    totalsQuery.select.mockReturnValue(totalsQuery)
    totalsQuery.eq.mockReturnValue(totalsQuery)

    const lineVotesQuery = {
      select: vi.fn(),
      eq: vi.fn(),
    }
    lineVotesQuery.select.mockReturnValue(lineVotesQuery)
    lineVotesQuery.eq
      .mockReturnValueOnce(lineVotesQuery)
      .mockReturnValueOnce(lineVotesQuery)
      .mockResolvedValueOnce({ count: 9, error: null })

    const remainingVotesQuery = {
      select: vi.fn(),
      eq: vi.fn(),
    }
    remainingVotesQuery.select.mockReturnValue(remainingVotesQuery)
    remainingVotesQuery.eq
      .mockReturnValueOnce(remainingVotesQuery)
      .mockResolvedValueOnce({ count: 709, error: null })

    supabaseMock.rpc.mockResolvedValue({ error: null })
    supabaseMock.from
      .mockReturnValueOnce(totalsQuery)
      .mockReturnValueOnce(lineVotesQuery)
      .mockReturnValueOnce(remainingVotesQuery)

    await expect(getVotingAccountSummary()).resolves.toEqual({
      ...totals,
      line_votes_completed: 9,
      remaining_votes: 709,
    })
    expect(supabaseMock.rpc).toHaveBeenCalledWith('refresh_daily_line_votes')
    expect(lineVotesQuery.select).toHaveBeenCalledWith('id', {
      count: 'exact',
      head: true,
    })
    expect(remainingVotesQuery.select).toHaveBeenCalledWith('id', {
      count: 'exact',
      head: true,
    })
  })

  it('counts platform additions and votes for the Manila calendar day', async () => {
    const counts = [221, 0, 53, 9]
    const queryCalls: Array<{
      table: string
      query: {
        select: ReturnType<typeof vi.fn>
        eq: ReturnType<typeof vi.fn>
        gte: ReturnType<typeof vi.fn>
        lt: ReturnType<typeof vi.fn>
      }
    }> = []
    supabaseMock.from.mockImplementation((table: string) => {
      const index = queryCalls.length
      const query = {
        select: vi.fn(),
        eq: vi.fn(),
        gte: vi.fn(),
        lt: vi.fn(),
      }
      query.select.mockReturnValue(query)
      query.eq.mockReturnValue(query)
      query.gte.mockReturnValue(query)
      query.lt.mockResolvedValue({ count: counts[index], error: null })
      queryCalls.push({ table, query })
      return query
    })

    const activity = await getDailyVotingAccountActivity(
      new Date('2026-12-23T16:00:00.000Z'),
    )

    expect(activity).toEqual({
      tboAddedToday: 221,
      lineAddedToday: 0,
      tboUsedToday: 53,
      lineUsedToday: 9,
    })
    expect(queryCalls.map(({ table }) => table)).toEqual([
      'voting_account_submission_history',
      'voting_account_submission_history',
      'voting_account_vote_history',
      'voting_account_vote_history',
    ])
    for (const [index, { query }] of queryCalls.entries()) {
      const timestampColumn = index < 2 ? 'submitted_at' : 'completed_at'
      const platform = index === 0 || index === 2 ? 'tbo' : 'line'
      expect(query.eq).toHaveBeenCalledWith('platform', platform)
      expect(query.gte).toHaveBeenCalledWith(timestampColumn, '2026-12-23T16:00:00.000Z')
      expect(query.lt).toHaveBeenCalledWith(timestampColumn, '2026-12-24T16:00:00.000Z')
    }
  })

  it('subscribes to account, totals, activity, and leaderboard baseline changes', () => {
    const onChange = vi.fn()
    const onStatusChange = vi.fn()

    subscribeToVotingAccountChanges(onChange, onStatusChange)

    expect(subscribeToRealtimeChanges).toHaveBeenCalledWith(
      'voting-account-data',
      [
        'voting_accounts',
        'voting_account_totals',
        'voting_account_vote_history',
        'voting_account_submission_history',
        'voting_account_removal_history',
        'leaderboard_vote_baselines',
      ],
      onChange,
      onStatusChange,
    )
  })

  it('removes accounts through the audited database function', async () => {
    await removeVotingAccount('account-1', 'wrong_password')

    expect(supabaseMock.rpc).toHaveBeenCalledWith('remove_voting_account', {
      p_account_id: 'account-1',
      p_reason: 'wrong_password',
    })
  })

  it('loads all removed account history newest-first in pages', async () => {
    const removal = {
      id: 'removal-1',
      account_id: 'account-1',
      email: 'account@example.com',
      platform: 'line' as const,
      removed_by_username: 'member',
      reason: 'wrong_password' as const,
      removed_at: '2026-12-24T00:00:00.000Z',
    }
    const query = {
      select: vi.fn(),
      order: vi.fn(),
      range: vi.fn(),
    }
    query.select.mockReturnValue(query)
    query.order.mockReturnValue(query)
    query.range
      .mockResolvedValueOnce({
        data: Array.from({ length: 500 }, (_, index) => ({
          ...removal,
          id: `removal-${index}`,
        })),
        error: null,
      })
      .mockResolvedValueOnce({ data: [removal], error: null })
    supabaseMock.from.mockReturnValue(query)

    const result = await listRemovedVotingAccounts()
    expect(result).toHaveLength(501)
    expect(supabaseMock.from).toHaveBeenCalledWith('voting_account_removal_history')
    expect(query.order).toHaveBeenCalledWith('removed_at', { ascending: false })
    expect(query.order).toHaveBeenCalledWith('id', { ascending: false })
    expect(query.range).toHaveBeenNthCalledWith(1, 0, 499)
    expect(query.range).toHaveBeenNthCalledWith(2, 500, 999)
  })

  it('schedules the LINE vote reset at 1 a.m. Manila time', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-23T16:59:59.000Z'))
    const onRollover = vi.fn()
    const stop = scheduleDailyLineVoteRefresh(onRollover)

    vi.advanceTimersByTime(1_099)
    expect(onRollover).not.toHaveBeenCalled()

    vi.advanceTimersByTime(1)
    expect(onRollover).toHaveBeenCalledOnce()
    stop()
  })

  it('refreshes daily activity at Manila midnight', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-23T15:59:59.000Z'))
    const onMidnight = vi.fn()
    const stop = scheduleDailyVotingActivityRefresh(onMidnight)

    vi.advanceTimersByTime(1_100)
    expect(onMidnight).toHaveBeenCalledOnce()
    stop()
  })
})

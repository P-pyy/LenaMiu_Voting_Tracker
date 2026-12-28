import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  getDailyVotingAccountActivity,
  getVotingAccountSummary,
  listRemovedVotingAccounts,
  listVotingAccounts,
  refreshDailyLineVotes,
  scheduleDailyVotingActivityRefresh,
  scheduleDailyLineVoteRefresh,
  subscribeToDashboardVotingAccountChanges,
  subscribeToAdminHistoryChanges,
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

  it('pages through all voting accounts without running the daily reset', async () => {
    const account = {
      id: 'account',
      email: 'voter@example.com',
      platform: 'tbo' as const,
      review_status: 'active' as const,
      vote_completed: false,
      notes: '',
      created_at: '2026-12-24T00:00:00.000Z',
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
          ...account,
          id: `account-${index}`,
        })),
        error: null,
      })
      .mockResolvedValueOnce({
        data: Array.from({ length: 500 }, (_, index) => ({
          ...account,
          id: `account-${index + 500}`,
        })),
        error: null,
      })
      .mockResolvedValueOnce({
        data: [{ ...account, id: 'account-1000' }],
        error: null,
      })
    supabaseMock.from.mockReturnValue(query)

    const accounts = await listVotingAccounts()

    expect(supabaseMock.rpc).not.toHaveBeenCalled()
    expect(supabaseMock.from).toHaveBeenCalledWith('voting_accounts')
    expect(query.select).toHaveBeenCalledWith(
      'id, email, platform, review_status, vote_completed',
    )
    expect(accounts).toHaveLength(1001)
    expect(query.order).toHaveBeenCalledWith('created_at', { ascending: false })
    expect(query.order).toHaveBeenCalledWith('id', { ascending: false })
    expect(query.range).toHaveBeenNthCalledWith(1, 0, 499)
    expect(query.range).toHaveBeenNthCalledWith(2, 500, 999)
    expect(query.range).toHaveBeenNthCalledWith(3, 1000, 1499)
  })

  it('runs the daily LINE reset only when explicitly requested', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-22T15:00:00.000Z'))
    await refreshDailyLineVotes()

    expect(supabaseMock.rpc).toHaveBeenCalledWith('refresh_daily_line_votes')
  })

  it('deduplicates reset calls within a reset window but runs again after 1 a.m. Manila time', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-23T16:59:00.000Z'))
    let finishReset: ((result: { error: null }) => void) | undefined
    supabaseMock.rpc.mockReturnValue(
      new Promise((resolve) => {
        finishReset = resolve
      }),
    )

    const firstReset = refreshDailyLineVotes()
    const concurrentReset = refreshDailyLineVotes()
    expect(supabaseMock.rpc).toHaveBeenCalledTimes(1)
    finishReset?.({ error: null })
    await Promise.all([firstReset, concurrentReset])

    vi.setSystemTime(new Date('2026-12-23T17:00:00.000Z'))
    supabaseMock.rpc.mockResolvedValue({ error: null })
    await refreshDailyLineVotes()
    expect(supabaseMock.rpc).toHaveBeenCalledTimes(2)
  })

  it('retries a failed reset instead of caching the failure', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-25T17:00:00.000Z'))
    supabaseMock.rpc
      .mockResolvedValueOnce({ error: new Error('reset failed') })
      .mockResolvedValueOnce({ error: null })

    await expect(refreshDailyLineVotes()).rejects.toThrow('reset failed')
    await expect(refreshDailyLineVotes()).resolves.toBeUndefined()
    expect(supabaseMock.rpc).toHaveBeenCalledTimes(2)
  })

  it('subscribes the dashboard only to account changes', () => {
    const onChange = vi.fn()
    const onStatusChange = vi.fn()

    subscribeToDashboardVotingAccountChanges(onChange, onStatusChange)

    expect(realtimeMock.subscribeToRealtimeChanges).toHaveBeenCalledWith(
      'dashboard-voting-account-data',
      ['voting_accounts'],
      onChange,
      onStatusChange,
    )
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

  it('loads overall daily account activity from the aggregate database function', async () => {
    supabaseMock.rpc.mockResolvedValue({
      data: [
        {
          tbo_added_today: 221,
          tbo_used_today: 53,
          line_added_today: 0,
          line_used_today: 9,
        },
      ],
      error: null,
    })

    const activity = await getDailyVotingAccountActivity()

    expect(activity).toEqual({
      tboAddedToday: 221,
      tboUsedToday: 53,
      lineAddedToday: 0,
      lineUsedToday: 9,
    })
    expect(supabaseMock.rpc).toHaveBeenCalledWith('get_daily_voting_account_activity')
    expect(supabaseMock.from).not.toHaveBeenCalled()
  })

  it('surfaces daily activity database errors instead of returning misleading counts', async () => {
    const error = new Error('Daily activity unavailable')
    supabaseMock.rpc.mockResolvedValue({ data: null, error })

    await expect(getDailyVotingAccountActivity()).rejects.toBe(error)
  })

  it('does not return zero activity when the aggregate function has no result', async () => {
    supabaseMock.rpc.mockResolvedValue({ data: [], error: null })

    await expect(getDailyVotingAccountActivity()).rejects.toThrow(
      "Unable to load today's voting activity.",
    )
  })

  it('subscribes admin history only to its vote and removal history tables', () => {
    const onChange = vi.fn()
    const onStatusChange = vi.fn()

    subscribeToAdminHistoryChanges(onChange, onStatusChange)

    expect(subscribeToRealtimeChanges).toHaveBeenCalledWith(
      'admin-history-data',
      ['voting_account_vote_history', 'voting_account_removal_history'],
      expect.any(Function),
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

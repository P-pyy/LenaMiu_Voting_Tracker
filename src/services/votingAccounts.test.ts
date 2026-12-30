import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  getDailyVotingAccountActivity,
  getNextVotingAccountAvailabilityAt,
  getVotingAccountSummary,
  listRemovedVotingAccountsPage,
  listVotingAccountsPage,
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
  ilike: vi.fn(),
  insert: vi.fn(),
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

  it('reads only the next available-account timestamp from the database', async () => {
    const availabilityAt = '2026-12-30T13:00:00.000Z'
    supabaseMock.rpc.mockResolvedValueOnce({ data: availabilityAt, error: null })

    await expect(getNextVotingAccountAvailabilityAt()).resolves.toBe(availabilityAt)
    expect(supabaseMock.rpc).toHaveBeenCalledWith('get_next_voting_account_availability')
  })

  it('loads only the requested account page and accurate server-side counts', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-30T12:00:00.000Z'))
    const account = {
      id: 'account',
      email: 'voter@example.com',
      platform: 'tbo' as const,
      review_status: 'active' as const,
      vote_completed: false,
      notes: '',
      created_at: '2026-12-24T00:00:00.000Z',
    }
    const pageQuery = {
      select: vi.fn(),
      eq: vi.fn(),
      lte: vi.fn(),
      order: vi.fn(),
      range: vi.fn().mockResolvedValue({
        data: [{ ...account, id: 'account-36' }],
        count: 46,
        error: null,
      }),
    }
    pageQuery.select.mockReturnValue(pageQuery)
    pageQuery.eq.mockReturnValue(pageQuery)
    pageQuery.lte.mockReturnValue(pageQuery)
    pageQuery.order.mockReturnValue(pageQuery)

    const availableCountQuery = {
      select: vi.fn(),
      eq: vi.fn(),
      lte: vi.fn(),
    }
    availableCountQuery.select.mockReturnValue(availableCountQuery)
    availableCountQuery.eq.mockReturnValue(availableCountQuery)
    availableCountQuery.lte.mockResolvedValue({ count: 17, error: null })
    const accountCountQuery = {
      select: vi.fn(),
      eq: vi.fn(),
      lte: vi.fn(),
    }
    accountCountQuery.select.mockReturnValue(accountCountQuery)
    accountCountQuery.eq.mockReturnValue(accountCountQuery)
    accountCountQuery.lte.mockResolvedValue({ count: 46, error: null })
    supabaseMock.from
      .mockReturnValueOnce(pageQuery)
      .mockReturnValueOnce(availableCountQuery)
      .mockReturnValueOnce(accountCountQuery)

    const result = await listVotingAccountsPage({
      platform: 'tbo',
      page: 2,
      pageSize: 35,
    })

    expect(supabaseMock.rpc).not.toHaveBeenCalled()
    expect(supabaseMock.from).toHaveBeenCalledWith('voting_accounts')
    expect(pageQuery.select).toHaveBeenCalledWith(
      'id, email, platform, review_status, vote_completed',
      { count: 'exact' },
    )
    expect(pageQuery.eq).toHaveBeenCalledWith('platform', 'tbo')
    expect(pageQuery.eq).toHaveBeenCalledWith('vote_completed', false)
    expect(pageQuery.lte).toHaveBeenCalledWith('created_at', '2026-12-30T11:00:00.000Z')
    expect(pageQuery.order).toHaveBeenCalledWith('created_at', { ascending: false })
    expect(pageQuery.order).toHaveBeenCalledWith('id', { ascending: false })
    expect(pageQuery.range).toHaveBeenCalledWith(35, 69)
    expect(result).toEqual({
      accounts: [{ ...account, id: 'account-36' }],
      totalCount: 46,
      accountCount: 46,
      availableCount: 17,
    })
  })

  it('filters accounts by email on the server and returns zero-result pages', async () => {
    const pageQuery = {
      select: vi.fn(),
      eq: vi.fn(),
      lte: vi.fn(),
      order: vi.fn(),
      ilike: vi.fn(),
      range: vi.fn().mockResolvedValue({ data: [], count: 0, error: null }),
    }
    pageQuery.select.mockReturnValue(pageQuery)
    pageQuery.eq.mockReturnValue(pageQuery)
    pageQuery.lte.mockReturnValue(pageQuery)
    pageQuery.order.mockReturnValue(pageQuery)
    pageQuery.ilike.mockReturnValue(pageQuery)

    const makeCountQuery = (
      result: { count: number; error: null },
      withIlike = false,
    ) => {
      const query = {
        select: vi.fn(),
        eq: vi.fn(),
        ilike: vi.fn(),
        lte: vi.fn(),
      }
      query.select.mockReturnValue(query)
      query.eq.mockReturnValue(query)
      query.lte.mockReturnValue(query)
      if (withIlike) query.ilike.mockResolvedValue(result)
      else query.lte.mockResolvedValue(result)
      return query
    }
    const availableCountQuery = makeCountQuery({ count: 0, error: null })
    const accountCountQuery = makeCountQuery({ count: 8, error: null })
    const totalCountQuery = {
      select: vi.fn(),
      eq: vi.fn(),
      ilike: vi.fn(),
      lte: vi.fn(),
    }
    totalCountQuery.select.mockReturnValue(totalCountQuery)
    totalCountQuery.eq.mockReturnValue(totalCountQuery)
    totalCountQuery.lte.mockReturnValue(totalCountQuery)
    totalCountQuery.ilike.mockResolvedValue({ count: 0, error: null })
    supabaseMock.from
      .mockReturnValueOnce(pageQuery)
      .mockReturnValueOnce(availableCountQuery)
      .mockReturnValueOnce(accountCountQuery)
      .mockReturnValueOnce(totalCountQuery)

    await expect(
      listVotingAccountsPage({
        platform: 'line',
        page: 1,
        pageSize: 20,
        searchTerm: 'mail_%',
      }),
    ).resolves.toEqual({
      accounts: [],
      totalCount: 0,
      accountCount: 8,
      availableCount: 0,
    })

    expect(pageQuery.ilike).toHaveBeenCalledWith('email', '%mail\\_\\%%')
    expect(pageQuery.range).not.toHaveBeenCalled()
  })

  it('returns an empty page without querying an invalid offset beyond platform total', async () => {
    const pageQuery = {
      select: vi.fn(),
      eq: vi.fn(),
      lte: vi.fn(),
      order: vi.fn(),
      range: vi.fn(),
    }
    pageQuery.select.mockReturnValue(pageQuery)
    pageQuery.eq.mockReturnValue(pageQuery)
    pageQuery.lte.mockReturnValue(pageQuery)
    pageQuery.order.mockReturnValue(pageQuery)

    const availableCountQuery = {
      select: vi.fn(),
      eq: vi.fn(),
      lte: vi.fn(),
    }
    availableCountQuery.select.mockReturnValue(availableCountQuery)
    availableCountQuery.eq.mockReturnValue(availableCountQuery)
    availableCountQuery.lte.mockResolvedValue({ count: 23, error: null })

    const accountCountQuery = {
      select: vi.fn(),
      eq: vi.fn(),
      lte: vi.fn(),
    }
    accountCountQuery.select.mockReturnValue(accountCountQuery)
    accountCountQuery.eq.mockReturnValue(accountCountQuery)
    accountCountQuery.lte.mockResolvedValue({ count: 23, error: null })

    supabaseMock.from
      .mockReturnValueOnce(pageQuery)
      .mockReturnValueOnce(availableCountQuery)
      .mockReturnValueOnce(accountCountQuery)

    await expect(
      listVotingAccountsPage({ platform: 'line', page: 5, pageSize: 13 }),
    ).resolves.toEqual({
      accounts: [],
      totalCount: 23,
      accountCount: 23,
      availableCount: 23,
    })
    expect(supabaseMock.from).toHaveBeenCalledTimes(3)
    expect(pageQuery.range).not.toHaveBeenCalled()
  })

  it('rejects invalid account pagination instead of issuing an unbounded query', async () => {
    await expect(
      listVotingAccountsPage({ platform: 'tbo', page: 0, pageSize: 20 }),
    ).rejects.toThrow('Voting account page must be a positive integer.')
    expect(supabaseMock.from).not.toHaveBeenCalled()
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

  it('subscribes the dashboard to account and email-free submission changes', () => {
    const onChange = vi.fn()
    const onStatusChange = vi.fn()

    subscribeToDashboardVotingAccountChanges(onChange, onStatusChange)

    expect(realtimeMock.subscribeToRealtimeChanges).toHaveBeenCalledWith(
      'dashboard-voting-account-data',
      ['voting_accounts', 'voting_account_submission_history'],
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

  it('loads only the requested removed-account history page newest-first', async () => {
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
    query.range.mockResolvedValue({
      data: [removal],
      count: 501,
      error: null,
    })
    supabaseMock.from.mockReturnValue(query)

    const result = await listRemovedVotingAccountsPage(2)
    expect(result).toEqual({ removals: [removal], totalCount: 501 })
    expect(supabaseMock.from).toHaveBeenCalledWith('voting_account_removal_history')
    expect(query.order).toHaveBeenCalledWith('removed_at', { ascending: false })
    expect(query.order).toHaveBeenCalledWith('id', { ascending: false })
    expect(query.range).toHaveBeenCalledWith(50, 99)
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

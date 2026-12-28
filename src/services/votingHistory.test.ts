import { beforeEach, describe, expect, it, vi } from 'vitest'

const supabaseMock = vi.hoisted(() => ({
  auth: { getUser: vi.fn() },
  from: vi.fn(),
}))

vi.mock('../lib/supabase', () => ({
  supabase: supabaseMock,
}))

import { listMyVotingHistoryPage } from './votingHistory'

function createPageQuery(data: unknown[]) {
  const query = {
    select: vi.fn(),
    order: vi.fn(),
    eq: vi.fn(),
    or: vi.fn(),
    range: vi.fn().mockResolvedValue({ data, error: null }),
  }
  query.select.mockReturnValue(query)
  query.order.mockReturnValue(query)
  query.eq.mockReturnValue(query)
  query.or.mockReturnValue(query)
  return query
}

describe('listMyVotingHistoryPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    supabaseMock.auth.getUser.mockResolvedValue({
      data: { user: { id: 'signed-in-member' } },
      error: null,
    })
  })

  it('loads a bounded page of authenticated personal history and today count', async () => {
    const history = [
      {
        id: 'vote-vote-1',
        platform: 'tbo',
        occurred_at: '2026-12-25T16:42:00.000Z',
        status: 'voted',
        email: 'voter.tbo@gmail.com',
      },
      {
        id: 'removal-removal-1',
        platform: 'line',
        occurred_at: '2026-12-25T16:40:00.000Z',
        status: 'removed',
        email: 'voter.line@gmail.com',
      },
    ]
    const pageQuery = createPageQuery(history)
    const countQuery = {
      select: vi.fn(),
      eq: vi.fn(),
      gte: vi.fn(),
      lt: vi.fn().mockResolvedValue({ count: 1, error: null }),
    }
    countQuery.select.mockReturnValue(countQuery)
    countQuery.eq.mockReturnValue(countQuery)
    countQuery.gte.mockReturnValue(countQuery)
    supabaseMock.from.mockReturnValueOnce(pageQuery).mockReturnValueOnce(countQuery)

    await expect(listMyVotingHistoryPage({ includeTodayCount: true })).resolves.toEqual({
      entries: history,
      hasMore: false,
      nextCursor: null,
      todayCount: 1,
    })
    expect(supabaseMock.from).toHaveBeenNthCalledWith(1, 'personal_voting_history')
    expect(pageQuery.select).toHaveBeenCalledWith(
      'id, platform, occurred_at, status, email',
    )
    expect(pageQuery.range).toHaveBeenCalledWith(0, 50)
    expect(countQuery.select).toHaveBeenCalledWith('id', {
      count: 'exact',
      head: true,
    })
    expect(countQuery.eq).toHaveBeenCalledWith('status', 'voted')
  })

  it('applies platform and cursor filters and exposes a stable next-page cursor', async () => {
    const rows = Array.from({ length: 51 }, (_, index) => ({
      id: `vote-${index + 1}`,
      platform: 'tbo',
      occurred_at: `2026-12-25T16:${String(50 - index).padStart(2, '0')}:00.000Z`,
      status: 'voted',
      email: `voter-${index + 1}@example.com`,
    }))
    const pageQuery = createPageQuery(rows)
    supabaseMock.from.mockReturnValue(pageQuery)

    const result = await listMyVotingHistoryPage({
      platform: 'tbo',
      cursor: { id: 'older-vote', occurred_at: '2026-12-25T16:00:00.000Z' },
    })
    const cursorEntry = rows[49]
    if (!cursorEntry) throw new Error('Expected a full history page in this test.')

    expect(pageQuery.eq).toHaveBeenCalledWith('platform', 'tbo')
    expect(pageQuery.or).toHaveBeenCalledWith(
      'occurred_at.lt.2026-12-25T16:00:00.000Z,and(occurred_at.eq.2026-12-25T16:00:00.000Z,id.lt.older-vote)',
    )
    expect(result.entries).toHaveLength(50)
    expect(result.hasMore).toBe(true)
    expect(result.nextCursor).toEqual({
      id: cursorEntry.id,
      occurred_at: cursorEntry.occurred_at,
    })
  })

  it('does not query history when there is no authenticated user', async () => {
    supabaseMock.auth.getUser.mockResolvedValue({
      data: { user: null },
      error: null,
    })

    await expect(listMyVotingHistoryPage()).rejects.toThrow(
      'Sign in to view your voting history.',
    )
    expect(supabaseMock.from).not.toHaveBeenCalled()
  })

  it('surfaces authentication errors instead of returning an empty history', async () => {
    const authError = new Error('Session expired.')
    supabaseMock.auth.getUser.mockResolvedValue({
      data: { user: null },
      error: authError,
    })

    await expect(listMyVotingHistoryPage()).rejects.toBe(authError)
    expect(supabaseMock.from).not.toHaveBeenCalled()
  })
})

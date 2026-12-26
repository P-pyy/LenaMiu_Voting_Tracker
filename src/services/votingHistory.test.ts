import { beforeEach, describe, expect, it, vi } from 'vitest'

const supabaseMock = vi.hoisted(() => ({
  auth: { getUser: vi.fn() },
  from: vi.fn(),
  select: vi.fn(),
  order: vi.fn(),
}))

vi.mock('../lib/supabase', () => ({
  supabase: supabaseMock,
}))

import { listMyVotingHistory } from './votingHistory'

describe('listMyVotingHistory', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('loads only authenticated personal history, including its account email', async () => {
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
    const query = {
      select: supabaseMock.select,
      order: supabaseMock.order,
    }
    supabaseMock.auth.getUser.mockResolvedValue({
      data: { user: { id: 'signed-in-member' } },
      error: null,
    })
    supabaseMock.from.mockReturnValue(query)
    supabaseMock.select.mockReturnValue(query)
    supabaseMock.order.mockResolvedValueOnce({ data: history, error: null })

    await expect(listMyVotingHistory()).resolves.toEqual([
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
    ])
    expect(supabaseMock.from).toHaveBeenCalledWith('personal_voting_history')
    expect(supabaseMock.select).toHaveBeenCalledWith(
      'id, platform, occurred_at, status, email',
    )
    expect(supabaseMock.order).toHaveBeenCalledWith('occurred_at', {
      ascending: false,
    })
  })

  it('does not query history when there is no authenticated user', async () => {
    supabaseMock.auth.getUser.mockResolvedValue({
      data: { user: null },
      error: null,
    })

    await expect(listMyVotingHistory()).rejects.toThrow(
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

    await expect(listMyVotingHistory()).rejects.toBe(authError)
    expect(supabaseMock.from).not.toHaveBeenCalled()
  })
})

import { describe, expect, it } from 'vitest'
import type {
  LeaderboardSubmission,
  LeaderboardVoteActivity,
} from '../services/leaderboard'
import {
  aggregateLeaderboard,
  getLeaderboardDateRange,
  getLeaderboardMetricValue,
} from './leaderboard'

const vote: LeaderboardVoteActivity = {
  member_id: 'member-1',
  member_name: 'first_member',
  platform: 'tbo',
  completed_at: '2026-06-12T10:00:00.000Z',
  vote_count: 1,
}

describe('getLeaderboardDateRange', () => {
  it('matches the existing local-calendar month and week boundaries', () => {
    const now = new Date('2026-06-12T12:00:00.000Z')
    const monthStart = new Date(now)
    monthStart.setDate(1)
    monthStart.setHours(0, 0, 0, 0)
    const weekStart = new Date(now)
    weekStart.setHours(0, 0, 0, 0)
    weekStart.setDate(weekStart.getDate() - ((weekStart.getDay() + 6) % 7))

    expect(getLeaderboardDateRange('This Month', now)).toEqual({
      start: monthStart.toISOString(),
      end: now.toISOString(),
    })
    expect(getLeaderboardDateRange('This Week', now)).toEqual({
      start: weekStart.toISOString(),
      end: now.toISOString(),
    })
    expect(getLeaderboardDateRange('All Time', now)).toBeUndefined()
  })
})

describe('aggregateLeaderboard', () => {
  it('ranks members who submitted accounts even if they have no votes', () => {
    const submissions: LeaderboardSubmission[] = [
      {
        member_id: 'member-2',
        member_name: 'second_member',
        submitted_at: '2026-06-12T11:00:00.000Z',
        platform: 'tbo',
      },
      {
        member_id: 'member-2',
        member_name: 'second_member',
        submitted_at: '2026-06-12T12:00:00.000Z',
        platform: 'line',
      },
    ]

    const members = aggregateLeaderboard([vote], submissions, 'All Time')
    const submittedMember = members.find(({ id }) => id === 'member-2')

    expect(members).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: 'member-1', submitted: 0, tbo: 1 }),
        expect.objectContaining({ id: 'member-2', submitted: 2, tbo: 0 }),
      ]),
    )
    expect(submittedMember).toBeDefined()
    if (!submittedMember)
      throw new Error('Expected the submitting member in the ranking.')
    expect(getLeaderboardMetricValue(submittedMember, 'submitted')).toBe(2)
  })

  it('filters submitted-account totals by the selected period', () => {
    const submissions: LeaderboardSubmission[] = [
      {
        member_id: 'member-2',
        member_name: 'second_member',
        submitted_at: '2026-06-12T11:00:00.000Z',
        platform: 'tbo',
      },
      {
        member_id: 'member-2',
        member_name: 'second_member',
        submitted_at: '2026-05-12T11:00:00.000Z',
        platform: 'line',
      },
    ]

    const members = aggregateLeaderboard(
      [],
      submissions,
      'This Month',
      [],
      new Date('2026-06-12T12:00:00.000Z'),
    )

    expect(members).toEqual([expect.objectContaining({ id: 'member-2', submitted: 1 })])
  })

  it('includes imported vote baselines in every period and merges matching usernames', () => {
    const baseline = [{ x_username: 'first_member', tbo_votes: 12, line_votes: 4 }]

    const members = aggregateLeaderboard(
      [vote],
      [],
      'This Week',
      baseline,
      new Date('2026-06-12T12:00:00.000Z'),
    )

    expect(members).toEqual([
      expect.objectContaining({
        id: 'member-1',
        name: '@first_member',
        tbo: 13,
        line: 4,
      }),
    ])
    const mergedMember = members.find(({ id }) => id === 'member-1')
    expect(mergedMember).toBeDefined()
    if (!mergedMember) throw new Error('Expected the imported member in the ranking.')
    expect(getLeaderboardMetricValue(mergedMember, 'total')).toBe(17)
  })

  it('includes imported account-submission baselines and merges matching usernames', () => {
    const submissionBaselines = [{ x_username: 'eli_ora_ii', accounts_submitted: 2277 }]

    const members = aggregateLeaderboard(
      [],
      [],
      'All Time',
      [],
      new Date('2026-06-12T12:00:00.000Z'),
      submissionBaselines,
    )

    expect(members).toEqual([
      expect.objectContaining({
        name: '@eli_ora_ii',
        submitted: 2277,
      }),
    ])
  })
})

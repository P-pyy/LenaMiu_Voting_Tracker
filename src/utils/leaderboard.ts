import type {
  LeaderboardSubmission,
  LeaderboardVoteActivity,
  LeaderboardVoteBaseline,
  LeaderboardSubmissionBaseline,
} from '../services/leaderboard'

export type LeaderboardMetric = 'total' | 'tbo' | 'line' | 'submitted'
export type LeaderboardPeriod = 'This Month' | 'This Week' | 'All Time'

export interface LeaderboardMember {
  id: string
  name: string
  tbo: number
  line: number
  submitted: number
}

export interface LeaderboardVoteTotals {
  tbo: number
  line: number
}

export function getLeaderboardDateRange(
  period: LeaderboardPeriod,
  now = new Date(),
): { start: string; end: string } | undefined {
  if (period === 'All Time') return undefined

  const start = new Date(now)
  if (period === 'This Month') {
    start.setDate(1)
    start.setHours(0, 0, 0, 0)
  } else {
    start.setHours(0, 0, 0, 0)
    const daysSinceMonday = (start.getDay() + 6) % 7
    start.setDate(start.getDate() - daysSinceMonday)
  }

  return { start: start.toISOString(), end: now.toISOString() }
}

export function getLeaderboardVoteBaselineTotals(
  baselines: LeaderboardVoteBaseline[],
): LeaderboardVoteTotals {
  return baselines.reduce(
    (totals, baseline) => ({
      tbo: totals.tbo + baseline.tbo_votes,
      line: totals.line + baseline.line_votes,
    }),
    { tbo: 0, line: 0 },
  )
}

function isWithinPeriod(
  timestamp: string,
  period: LeaderboardPeriod,
  now: Date,
): boolean {
  const date = new Date(timestamp)
  if (period === 'All Time') return true
  if (period === 'This Month') {
    return date.getFullYear() === now.getFullYear() && date.getMonth() === now.getMonth()
  }

  const firstDayOfWeek = new Date(now)
  firstDayOfWeek.setHours(0, 0, 0, 0)
  const daysSinceMonday = (firstDayOfWeek.getDay() + 6) % 7
  firstDayOfWeek.setDate(firstDayOfWeek.getDate() - daysSinceMonday)
  return date >= firstDayOfWeek && date <= now
}

export function getLeaderboardMetricValue(
  member: LeaderboardMember,
  metric: LeaderboardMetric,
): number {
  if (metric === 'total') return member.tbo + member.line
  return member[metric]
}

export function aggregateLeaderboard(
  votes: LeaderboardVoteActivity[],
  submissions: LeaderboardSubmission[],
  period: LeaderboardPeriod,
  voteBaselines: LeaderboardVoteBaseline[] = [],
  now = new Date(),
  submissionBaselines: LeaderboardSubmissionBaseline[] = [],
): LeaderboardMember[] {
  const members = new Map<string, LeaderboardMember>()

  const getMember = (id: string, name: string) => {
    const username = name.trim().replace(/^@/, '').toLowerCase()
    const key = username || id
    const member = members.get(key) ?? {
      id,
      name: `@${username || id}`,
      tbo: 0,
      line: 0,
      submitted: 0,
    }
    members.set(key, member)
    return member
  }

  for (const vote of votes) {
    if (!isWithinPeriod(vote.completed_at, period, now)) continue

    const member = getMember(vote.member_id, vote.member_name)
    if (vote.platform === 'tbo') member.tbo += vote.vote_count
    else member.line += vote.vote_count
  }

  for (const submission of submissions) {
    if (!isWithinPeriod(submission.submitted_at, period, now)) continue
    getMember(submission.member_id, submission.member_name).submitted += 1
  }

  for (const baseline of voteBaselines) {
    const member = getMember(`baseline:${baseline.x_username}`, baseline.x_username)
    member.tbo += baseline.tbo_votes
    member.line += baseline.line_votes
  }

  for (const baseline of submissionBaselines) {
    const member = getMember(
      `submission-baseline:${baseline.x_username}`,
      baseline.x_username,
    )
    member.submitted += baseline.accounts_submitted
  }

  return Array.from(members.values())
}

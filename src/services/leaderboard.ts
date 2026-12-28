import { supabase } from '../lib/supabase'
import type { AccountPlatform, MemberRole } from '../types/dashboard'
import type { LeaderboardVoteTotals } from '../utils/leaderboard'
import { subscribeToRealtimeChanges, type RealtimeConnectionStatus } from './realtime'

export type LeaderboardRealtimeStatus = RealtimeConnectionStatus

export interface LeaderboardVote {
  member_id: string
  member_name: string
  account_id: string
  email: string | null
  platform: AccountPlatform
  completed_at: string
  member_role?: MemberRole | null
}

export interface LeaderboardVoteActivity {
  member_id: string
  member_name: string
  platform: AccountPlatform
  completed_at: string
  vote_count: number
}

export interface LeaderboardSubmission {
  member_id: string
  member_name: string
  submitted_at: string
  platform: AccountPlatform
}

export interface LeaderboardDateRange {
  start: string
  end: string
}

export type LeaderboardTable =
  | 'voting_account_vote_history'
  | 'voting_account_submission_history'
  | 'leaderboard_vote_baselines'
  | 'leaderboard_submission_baselines'

export interface AdminLeaderboardVoteFilters {
  page: number
  pageSize: number
  memberSearch?: string
  date?: string
  platform?: AccountPlatform | 'all'
}

export interface AdminLeaderboardVotePage {
  votes: LeaderboardVote[]
  totalCount: number
  recordCount: number
}

export interface LeaderboardVoteBaseline {
  x_username: string
  tbo_votes: number
  line_votes: number
}

export interface LeaderboardSubmissionBaseline {
  x_username: string
  accounts_submitted: number
}

const HISTORY_PAGE_SIZE = 500
export const ADMIN_VOTE_HISTORY_PAGE_SIZE = 25

export function subscribeToLeaderboardChanges(
  onChange: (changedTables: readonly LeaderboardTable[]) => void,
  onStatusChange: (status: LeaderboardRealtimeStatus, error?: Error) => void,
): () => void {
  return subscribeToRealtimeChanges(
    'leaderboard-data',
    [
      'voting_account_vote_history',
      'voting_account_submission_history',
      'leaderboard_vote_baselines',
      'leaderboard_submission_baselines',
    ],
    (tables) => {
      const changedTables = tables.filter(
        (table): table is LeaderboardTable =>
          table === 'voting_account_vote_history' ||
          table === 'voting_account_submission_history' ||
          table === 'leaderboard_vote_baselines' ||
          table === 'leaderboard_submission_baselines',
      )
      onChange(changedTables)
    },
    onStatusChange,
  )
}

export async function listLeaderboardVoteBaselines(): Promise<LeaderboardVoteBaseline[]> {
  if (!supabase) throw new Error('Supabase is not configured for this application.')

  const { data, error } = await supabase
    .from('leaderboard_vote_baselines')
    .select('x_username, tbo_votes, line_votes')
    .order('x_username', { ascending: true })

  if (error) throw error
  return data
}

export async function listLeaderboardSubmissionBaselines(): Promise<
  LeaderboardSubmissionBaseline[]
> {
  if (!supabase) throw new Error('Supabase is not configured for this application.')

  const { data, error } = await supabase
    .from('leaderboard_submission_baselines')
    .select('x_username, accounts_submitted')
    .order('x_username', { ascending: true })

  if (error) throw error
  return data
}

export async function getAllTimeLeaderboardVoteTotals(): Promise<LeaderboardVoteTotals> {
  if (!supabase) throw new Error('Supabase is not configured for this application.')

  const { data, error } = await supabase.rpc('get_all_time_leaderboard_vote_totals')

  if (error) throw error
  const totals = data[0]
  if (!totals) throw new Error('Unable to load all-time leaderboard vote totals.')

  return {
    tbo: totals.tbo,
    line: totals.line,
  }
}

function escapeLikePattern(value: string): string {
  return value.replace(/[\\%_]/g, '\\$&')
}

function getManilaDayRange(day: string): LeaderboardDateRange {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) {
    throw new Error('Vote history date must use YYYY-MM-DD format.')
  }
  const calendarDate = new Date(`${day}T00:00:00.000Z`)
  if (
    Number.isNaN(calendarDate.getTime()) ||
    calendarDate.toISOString().slice(0, 10) !== day
  ) {
    throw new Error('Vote history date is invalid.')
  }
  const startDate = new Date(`${day}T00:00:00+08:00`)
  return {
    start: startDate.toISOString(),
    end: new Date(startDate.getTime() + 24 * 60 * 60 * 1000).toISOString(),
  }
}

export async function listLeaderboardVotes({
  page,
  pageSize,
  memberSearch = '',
  date,
  platform = 'all',
}: AdminLeaderboardVoteFilters): Promise<AdminLeaderboardVotePage> {
  if (!supabase) throw new Error('Supabase is not configured for this application.')
  if (!Number.isSafeInteger(page) || page < 1) {
    throw new Error('Vote history page must be a positive integer.')
  }
  if (!Number.isSafeInteger(pageSize) || pageSize < 1) {
    throw new Error('Vote history page size must be a positive integer.')
  }

  const offset = (page - 1) * pageSize
  if (!Number.isSafeInteger(offset)) {
    throw new Error('Vote history page is outside the supported range.')
  }

  const dateRange = date ? getManilaDayRange(date) : null
  let query = supabase
    .from('admin_leaderboard_votes')
    .select('member_id, member_name, account_id, email, platform, completed_at', {
      count: 'exact',
    })
    .order('completed_at', { ascending: false })
    .order('account_id', { ascending: false })

  const normalizedSearch = memberSearch.trim().replace(/^@/, '')
  if (normalizedSearch) {
    query = query.ilike('member_name', `%${escapeLikePattern(normalizedSearch)}%`)
  }
  if (platform !== 'all') query = query.eq('platform', platform)
  if (dateRange) {
    query = query
      .gte('completed_at', dateRange.start)
      .lt('completed_at', dateRange.end)
  }

  const hasFilters = Boolean(normalizedSearch || date || platform !== 'all')
  const unfilteredCountQuery = hasFilters
    ? supabase
        .from('admin_leaderboard_votes')
        .select('account_id', { count: 'exact', head: true })
    : null
  const [pageResult, recordCountResult] = await Promise.all([
    query.range(offset, offset + pageSize - 1),
    unfilteredCountQuery,
  ])
  const { data, count, error } = pageResult
  if (error) throw error
  if (count === null) throw new Error('Unable to count vote history.')
  if (recordCountResult?.error) throw recordCountResult.error
  if (recordCountResult && recordCountResult.count === null) {
    throw new Error('Unable to count all vote history records.')
  }
  const recordCount = recordCountResult?.count ?? count

  const votes = data.filter(
    (vote): vote is LeaderboardVote =>
      vote.member_id !== null &&
      vote.member_name !== null &&
      vote.account_id !== null &&
      vote.platform !== null &&
      vote.completed_at !== null,
  )
  const memberIds = [...new Set(votes.map((vote) => vote.member_id))]
  if (memberIds.length === 0) return { votes, totalCount: count, recordCount }

  const { data: profiles, error: profilesError } = await supabase
    .from('profiles')
    .select('id, role')
    .in('id', memberIds)
  if (profilesError) throw profilesError

  const memberRoles = new Map(profiles.map((profile) => [profile.id, profile.role]))
  return {
    votes: votes.map((vote) => ({
      ...vote,
      member_role: memberRoles.get(vote.member_id) ?? null,
    })),
    totalCount: count,
    recordCount,
  }
}

export async function listLeaderboardVoteActivity(
  dateRange?: LeaderboardDateRange,
): Promise<LeaderboardVoteActivity[]> {
  if (!supabase) throw new Error('Supabase is not configured for this application.')

  const activity: LeaderboardVoteActivity[] = []
  for (let offset = 0; ; offset += HISTORY_PAGE_SIZE) {
    let query = supabase
      .from('leaderboard_votes')
      .select('member_id, member_name, platform, completed_at, vote_count')
      .order('completed_at', { ascending: true })
      .order('member_id', { ascending: true })
      .order('platform', { ascending: true })
    if (dateRange) {
      query = query
        .gte('completed_at', dateRange.start)
        .lte('completed_at', dateRange.end)
    }
    const { data, error } = await query.range(offset, offset + HISTORY_PAGE_SIZE - 1)

    if (error) throw error
    activity.push(
      ...data.filter(
        (vote): vote is LeaderboardVoteActivity =>
          vote.member_id !== null &&
          vote.member_name !== null &&
          vote.platform !== null &&
          vote.completed_at !== null &&
          vote.vote_count !== null,
      ),
    )
    if (data.length < HISTORY_PAGE_SIZE) return activity
  }
}

export async function listLeaderboardSubmissions(
  dateRange?: LeaderboardDateRange,
): Promise<LeaderboardSubmission[]> {
  if (!supabase) throw new Error('Supabase is not configured for this application.')

  const submissions: LeaderboardSubmission[] = []
  for (let offset = 0; ; offset += HISTORY_PAGE_SIZE) {
    let query = supabase
      .from('leaderboard_submissions')
      .select('member_id, member_name, submitted_at, platform')
      .order('submitted_at', { ascending: true })
      .order('account_id', { ascending: true })
    if (dateRange) {
      query = query
        .gte('submitted_at', dateRange.start)
        .lte('submitted_at', dateRange.end)
    }
    const { data, error } = await query.range(offset, offset + HISTORY_PAGE_SIZE - 1)

    if (error) throw error
    submissions.push(
      ...data.filter(
        (submission): submission is LeaderboardSubmission =>
          submission.member_id !== null &&
          submission.member_name !== null &&
          submission.submitted_at !== null &&
          submission.platform !== null,
      ),
    )
    if (data.length < HISTORY_PAGE_SIZE) return submissions
  }
}

import { supabase } from '../lib/supabase'
import type { AccountPlatform } from '../types/dashboard'
import { getLeaderboardVoteBaselineTotals } from '../utils/leaderboard'
import { subscribeToRealtimeChanges, type RealtimeConnectionStatus } from './realtime'

export type LeaderboardRealtimeStatus = RealtimeConnectionStatus

export interface LeaderboardVote {
  member_id: string
  member_name: string
  account_id: string
  email: string | null
  platform: AccountPlatform
  completed_at: string
}

export interface LeaderboardSubmission {
  account_id: string
  member_id: string
  member_name: string
  submitted_at: string
  platform: AccountPlatform
}

export interface LeaderboardVoteBaseline {
  x_username: string
  tbo_votes: number
  line_votes: number
}

const HISTORY_PAGE_SIZE = 500

export function subscribeToLeaderboardChanges(
  onChange: () => void,
  onStatusChange: (status: LeaderboardRealtimeStatus, error?: Error) => void,
): () => void {
  return subscribeToRealtimeChanges(
    'leaderboard-data',
    [
      'voting_account_vote_history',
      'voting_account_submission_history',
      'leaderboard_vote_baselines',
    ],
    onChange,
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

export async function getAllTimeTboLeaderboardVotes(): Promise<number> {
  if (!supabase) throw new Error('Supabase is not configured for this application.')

  const [totals, baselines] = await Promise.all([
    supabase
      .from('voting_account_totals')
      .select('tbo_votes_completed')
      .eq('singleton', true)
      .single(),
    listLeaderboardVoteBaselines(),
  ])

  if (totals.error) throw totals.error
  return totals.data.tbo_votes_completed + getLeaderboardVoteBaselineTotals(baselines).tbo
}

export async function listLeaderboardVotes(): Promise<LeaderboardVote[]> {
  if (!supabase) throw new Error('Supabase is not configured for this application.')

  const votes: LeaderboardVote[] = []
  for (let offset = 0; ; offset += HISTORY_PAGE_SIZE) {
    const { data, error } = await supabase
      .from('leaderboard_votes')
      .select('member_id, member_name, account_id, email, platform, completed_at')
      .order('completed_at', { ascending: true })
      .order('account_id', { ascending: true })
      .range(offset, offset + HISTORY_PAGE_SIZE - 1)

    if (error) throw error
    votes.push(
      ...data.filter(
        (vote): vote is LeaderboardVote =>
          vote.member_id !== null &&
          vote.member_name !== null &&
          vote.account_id !== null &&
          vote.platform !== null &&
          vote.completed_at !== null,
      ),
    )
    if (data.length < HISTORY_PAGE_SIZE) return votes
  }
}

export async function listLeaderboardSubmissions(): Promise<LeaderboardSubmission[]> {
  if (!supabase) throw new Error('Supabase is not configured for this application.')

  const submissions: LeaderboardSubmission[] = []
  for (let offset = 0; ; offset += HISTORY_PAGE_SIZE) {
    const { data, error } = await supabase
      .from('leaderboard_submissions')
      .select('member_id, member_name, submitted_at, platform, account_id')
      .order('submitted_at', { ascending: true })
      .order('account_id', { ascending: true })
      .range(offset, offset + HISTORY_PAGE_SIZE - 1)

    if (error) throw error
    submissions.push(
      ...data.filter(
        (submission): submission is LeaderboardSubmission =>
          submission.account_id !== null &&
          submission.member_id !== null &&
          submission.member_name !== null &&
          submission.submitted_at !== null &&
          submission.platform !== null,
      ),
    )
    if (data.length < HISTORY_PAGE_SIZE) return submissions
  }
}

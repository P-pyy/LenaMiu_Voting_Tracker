import { supabase } from '../lib/supabase'
import type { AccountPlatform, MemberRole } from '../types/dashboard'
import {
  getLeaderboardVoteBaselineTotals,
  type LeaderboardVoteTotals,
} from '../utils/leaderboard'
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

export interface LeaderboardSubmissionBaseline {
  x_username: string
  accounts_submitted: number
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
      'leaderboard_submission_baselines',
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

  const [tboTotals, voteActivity, baselines] = await Promise.all([
    supabase
      .from('voting_account_totals')
      .select('tbo_votes_completed')
      .eq('singleton', true)
      .single(),
    listLeaderboardVoteActivity(),
    listLeaderboardVoteBaselines(),
  ])

  if (tboTotals.error) throw tboTotals.error

  const baselineTotals = getLeaderboardVoteBaselineTotals(baselines)
  return {
    tbo: tboTotals.data.tbo_votes_completed + baselineTotals.tbo,
    line:
      voteActivity.reduce(
        (total, activity) =>
          activity.platform === 'line' ? total + activity.vote_count : total,
        0,
      ) + baselineTotals.line,
  }
}

export async function listLeaderboardVotes(): Promise<LeaderboardVote[]> {
  if (!supabase) throw new Error('Supabase is not configured for this application.')

  const votes: LeaderboardVote[] = []
  for (let offset = 0; ; offset += HISTORY_PAGE_SIZE) {
    const { data, error } = await supabase
      .from('admin_leaderboard_votes')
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
    if (data.length < HISTORY_PAGE_SIZE) {
      if (votes.length === 0) return votes

      const { data: profiles, error: profilesError } = await supabase
        .from('profiles')
        .select('id, role')

      if (profilesError) throw profilesError

      const memberRoles = new Map(profiles.map((profile) => [profile.id, profile.role]))
      return votes.map((vote) => ({
        ...vote,
        member_role: memberRoles.get(vote.member_id) ?? null,
      }))
    }
  }
}

export async function listLeaderboardVoteActivity(): Promise<LeaderboardVoteActivity[]> {
  if (!supabase) throw new Error('Supabase is not configured for this application.')

  const activity: LeaderboardVoteActivity[] = []
  for (let offset = 0; ; offset += HISTORY_PAGE_SIZE) {
    const { data, error } = await supabase
      .from('leaderboard_votes')
      .select('member_id, member_name, platform, completed_at, vote_count')
      .order('completed_at', { ascending: true })
      .order('member_id', { ascending: true })
      .range(offset, offset + HISTORY_PAGE_SIZE - 1)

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

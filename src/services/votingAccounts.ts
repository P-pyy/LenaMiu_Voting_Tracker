import type {
  AccountPlatform,
  AccountRemovalReason,
  AccountReviewStatus,
  RemovedVotingAccount,
  VotingAccount,
  VotingAccountSummary,
  VotingAccountTotals,
} from '../types/dashboard'
import { supabase } from '../lib/supabase'
import { subscribeToRealtimeChanges, type RealtimeConnectionStatus } from './realtime'

const REMOVAL_HISTORY_PAGE_SIZE = 500

function requireSupabase() {
  if (!supabase) throw new Error('Supabase is not configured for this application.')
  return supabase
}

export async function listVotingAccounts(): Promise<VotingAccount[]> {
  const client = requireSupabase()
  const { error: refreshError } = await client.rpc('refresh_daily_line_votes')
  if (refreshError) throw refreshError

  const { data, error } = await client
    .from('voting_accounts')
    .select('id, email, platform, review_status, vote_completed, notes, created_at')
    .order('created_at', { ascending: false })

  if (error) throw error
  return data
}

export async function getVotingAccountTotals(): Promise<VotingAccountTotals> {
  const client = requireSupabase()
  const { data, error } = await client
    .from('voting_account_totals')
    .select(
      'total_accounts, tbo_votes_completed, tbo_accounts_submitted, line_accounts_submitted',
    )
    .eq('singleton', true)
    .single()

  if (error) throw error
  return data
}

export async function getVotingAccountSummary(): Promise<VotingAccountSummary> {
  const client = requireSupabase()
  const { error: refreshError } = await client.rpc('refresh_daily_line_votes')
  if (refreshError) throw refreshError

  const [totals, lineVotes, remainingVotes] = await Promise.all([
    getVotingAccountTotals(),
    client
      .from('voting_accounts')
      .select('id', { count: 'exact', head: true })
      .eq('platform', 'line')
      .eq('review_status', 'active')
      .eq('vote_completed', true),
    client
      .from('voting_accounts')
      .select('id', { count: 'exact', head: true })
      .eq('review_status', 'active')
      .eq('vote_completed', false),
  ])

  if (lineVotes.error) throw lineVotes.error
  if (remainingVotes.error) throw remainingVotes.error
  if (lineVotes.count === null || remainingVotes.count === null) {
    throw new Error('Unable to count voting account totals.')
  }

  return {
    ...totals,
    line_votes_completed: lineVotes.count,
    remaining_votes: remainingVotes.count,
  }
}

export interface DailyVotingAccountActivity {
  tboAddedToday: number
  tboUsedToday: number
  lineAddedToday: number
  lineUsedToday: number
}

function getManilaDayRange(now: Date): { start: string; end: string } {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Manila',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now)
  const getPart = (type: 'year' | 'month' | 'day') =>
    Number(parts.find((part) => part.type === type)?.value)
  const year = getPart('year')
  const month = getPart('month')
  const day = getPart('day')

  if (![year, month, day].every(Number.isInteger)) {
    throw new Error('Unable to determine the Manila calendar date.')
  }

  const startDate = new Date(Date.UTC(year, month - 1, day, -8))
  return {
    start: startDate.toISOString(),
    end: new Date(startDate.getTime() + 24 * 60 * 60 * 1000).toISOString(),
  }
}

export async function getDailyVotingAccountActivity(
  now = new Date(),
): Promise<DailyVotingAccountActivity> {
  const client = requireSupabase()
  const { start, end } = getManilaDayRange(now)
  const [tboAdded, lineAdded, tboUsed, lineUsed] = await Promise.all([
    client
      .from('voting_account_submission_history')
      .select('account_id', { count: 'exact', head: true })
      .eq('platform', 'tbo')
      .gte('submitted_at', start)
      .lt('submitted_at', end),
    client
      .from('voting_account_submission_history')
      .select('account_id', { count: 'exact', head: true })
      .eq('platform', 'line')
      .gte('submitted_at', start)
      .lt('submitted_at', end),
    client
      .from('voting_account_vote_history')
      .select('id', { count: 'exact', head: true })
      .eq('platform', 'tbo')
      .gte('completed_at', start)
      .lt('completed_at', end),
    client
      .from('voting_account_vote_history')
      .select('id', { count: 'exact', head: true })
      .eq('platform', 'line')
      .gte('completed_at', start)
      .lt('completed_at', end),
  ])

  if (tboAdded.error) throw tboAdded.error
  if (lineAdded.error) throw lineAdded.error
  if (tboUsed.error) throw tboUsed.error
  if (lineUsed.error) throw lineUsed.error
  if (
    tboAdded.count === null ||
    lineAdded.count === null ||
    tboUsed.count === null ||
    lineUsed.count === null
  ) {
    throw new Error("Unable to count today's voting activity.")
  }

  return {
    tboAddedToday: tboAdded.count,
    lineAddedToday: lineAdded.count,
    tboUsedToday: tboUsed.count,
    lineUsedToday: lineUsed.count,
  }
}

export async function submitVotingAccounts(
  emails: string[],
  platform: AccountPlatform,
  notes: string,
): Promise<void> {
  const client = requireSupabase()
  const { error } = await client.from('voting_accounts').insert(
    emails.map((email) => ({
      email,
      platform,
      notes,
      review_status: 'active',
    })),
  )

  if (error) throw error
}

export type VotingAccountRealtimeStatus = RealtimeConnectionStatus

export function scheduleDailyVotingActivityRefresh(onMidnight: () => void): () => void {
  let timer: ReturnType<typeof setTimeout>

  const scheduleNextRefresh = () => {
    const { end } = getManilaDayRange(new Date())
    const delay = Math.max(1_000, Date.parse(end) - Date.now() + 100)

    timer = setTimeout(() => {
      onMidnight()
      scheduleNextRefresh()
    }, delay)
  }

  scheduleNextRefresh()
  return () => clearTimeout(timer)
}

export function scheduleDailyLineVoteRefresh(onRollover: () => void): () => void {
  const manilaClock = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Manila',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  })
  let timer: ReturnType<typeof setTimeout>

  const scheduleNextRefresh = () => {
    const parts = manilaClock.formatToParts(new Date())
    const getPart = (type: 'hour' | 'minute' | 'second') =>
      Number(parts.find((part) => part.type === type)?.value)
    const hour = getPart('hour')
    const minute = getPart('minute')
    const second = getPart('second')
    const secondsSinceMidnight = hour * 3_600 + minute * 60 + second
    const nextOneAm = hour < 1 ? 3_600 : 90_000
    const secondsUntilReset = nextOneAm - secondsSinceMidnight
    const delay = Math.max(1_000, secondsUntilReset * 1_000 - (Date.now() % 1_000) + 100)

    timer = setTimeout(() => {
      onRollover()
      scheduleNextRefresh()
    }, delay)
  }

  scheduleNextRefresh()
  return () => clearTimeout(timer)
}

export function subscribeToVotingAccountChanges(
  onChange: () => void,
  onStatusChange: (status: VotingAccountRealtimeStatus, error?: Error) => void,
): () => void {
  return subscribeToRealtimeChanges(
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
}

export async function setAccountReviewStatus(
  id: string,
  status: AccountReviewStatus,
): Promise<void> {
  const client = requireSupabase()
  const { error } = await client
    .from('voting_accounts')
    .update({ review_status: status })
    .eq('id', id)

  if (error) throw error
}

export async function markVoteCompleted(id: string): Promise<void> {
  const client = requireSupabase()
  const { error } = await client.rpc('mark_vote_completed', {
    p_account_id: id,
  })

  if (error) throw error
}

export async function removeVotingAccount(
  id: string,
  reason: AccountRemovalReason,
): Promise<void> {
  const client = requireSupabase()
  const { error } = await client.rpc('remove_voting_account', {
    p_account_id: id,
    p_reason: reason,
  })

  if (error) throw error
}

export async function listRemovedVotingAccounts(): Promise<RemovedVotingAccount[]> {
  const client = requireSupabase()
  const removals: RemovedVotingAccount[] = []

  for (let offset = 0; ; offset += REMOVAL_HISTORY_PAGE_SIZE) {
    const { data, error } = await client
      .from('voting_account_removal_history')
      .select('id, account_id, email, platform, removed_by_username, reason, removed_at')
      .order('removed_at', { ascending: false })
      .order('id', { ascending: false })
      .range(offset, offset + REMOVAL_HISTORY_PAGE_SIZE - 1)

    if (error) throw error
    removals.push(...data)
    if (data.length < REMOVAL_HISTORY_PAGE_SIZE) return removals
  }
}

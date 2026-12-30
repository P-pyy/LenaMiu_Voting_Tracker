import type {
  AccountPlatform,
  AccountRemovalReason,
  AccountReviewStatus,
  RemovedVotingAccount,
  VotingAccountListItem,
  VotingAccountSummary,
  VotingAccountTotals,
} from '../types/dashboard'
import { supabase } from '../lib/supabase'
import { subscribeToRealtimeChanges, type RealtimeConnectionStatus } from './realtime'

export const VOTING_ACCOUNT_PAGE_SIZE = 35
export const REMOVAL_HISTORY_PAGE_SIZE = 50
export const VOTING_ACCOUNT_AVAILABILITY_DELAY_MS = 60 * 60 * 1_000
const completedLineResetWindows = new Set<string>()
const lineResetRequests = new Map<string, Promise<void>>()

function requireSupabase() {
  if (!supabase) throw new Error('Supabase is not configured for this application.')
  return supabase
}

export async function getNextVotingAccountAvailabilityAt(): Promise<string | null> {
  const { data, error } = await requireSupabase().rpc(
    'get_next_voting_account_availability',
  )
  if (error) throw error
  if (data !== null && (typeof data !== 'string' || !Number.isFinite(Date.parse(data)))) {
    throw new Error('Unable to read the next voting account availability time.')
  }
  return data
}

export interface VotingAccountPageRequest {
  platform: AccountPlatform
  page: number
  pageSize: number
  searchTerm?: string
}

export interface VotingAccountPage {
  accounts: VotingAccountListItem[]
  totalCount: number
  accountCount: number
  availableCount: number
}

function escapeLikePattern(value: string): string {
  return value.replace(/[\\%_]/g, '\\$&')
}

export async function listVotingAccountsPage({
  platform,
  page,
  pageSize,
  searchTerm = '',
}: VotingAccountPageRequest): Promise<VotingAccountPage> {
  if (!Number.isSafeInteger(page) || page < 1) {
    throw new Error('Voting account page must be a positive integer.')
  }
  if (!Number.isSafeInteger(pageSize) || pageSize < 1) {
    throw new Error('Voting account page size must be a positive integer.')
  }

  const client = requireSupabase()
  const normalizedSearch = searchTerm.trim()
  const availabilityCutoff = new Date(
    Date.now() - VOTING_ACCOUNT_AVAILABILITY_DELAY_MS,
  ).toISOString()
  let accountQuery = client
    .from('voting_accounts')
    .select('id, email, platform, review_status, vote_completed', { count: 'exact' })
    .eq('platform', platform)
    .eq('vote_completed', false)
    .lte('created_at', availabilityCutoff)
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })

  if (normalizedSearch) {
    accountQuery = accountQuery.ilike('email', `%${escapeLikePattern(normalizedSearch)}%`)
  }

  const offset = (page - 1) * pageSize
  if (!Number.isSafeInteger(offset)) {
    throw new Error('Voting account page is outside the supported range.')
  }

  const availableCountQuery = client
    .from('voting_accounts')
    .select('id', { count: 'exact', head: true })
    .eq('platform', platform)
    .eq('review_status', 'active')
    .eq('vote_completed', false)
    .lte('created_at', availabilityCutoff)

  const accountCountQuery = client
    .from('voting_accounts')
    .select('id', { count: 'exact', head: true })
    .eq('platform', platform)
    .eq('vote_completed', false)
    .lte('created_at', availabilityCutoff)

  const totalCountQuery = normalizedSearch
    ? client
        .from('voting_accounts')
        .select('id', { count: 'exact', head: true })
        .eq('platform', platform)
        .eq('vote_completed', false)
        .lte('created_at', availabilityCutoff)
        .ilike('email', `%${escapeLikePattern(normalizedSearch)}%`)
    : null

  const [availableCountResult, accountCountResult, totalCountResult] = await Promise.all([
    availableCountQuery,
    accountCountQuery,
    totalCountQuery,
  ])

  if (availableCountResult.error) throw availableCountResult.error
  if (accountCountResult?.error) throw accountCountResult.error
  if (totalCountResult?.error) throw totalCountResult.error
  if (
    accountCountResult.count === null ||
    availableCountResult.count === null ||
    (totalCountResult && totalCountResult.count === null)
  ) {
    throw new Error('Unable to count voting accounts.')
  }

  const totalCount = totalCountResult?.count ?? accountCountResult.count
  const pageResult =
    offset >= totalCount
      ? { data: [], count: totalCount, error: null }
      : await accountQuery.range(offset, offset + pageSize - 1)

  if (pageResult.error) throw pageResult.error
  if (pageResult.count === null) {
    throw new Error('Unable to count voting accounts.')
  }

  return {
    accounts: pageResult.data,
    totalCount,
    accountCount: accountCountResult.count,
    availableCount: availableCountResult.count,
  }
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
  await refreshDailyLineVotes()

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

export async function getDailyVotingAccountActivity(): Promise<DailyVotingAccountActivity> {
  const client = requireSupabase()
  const { data, error } = await client.rpc('get_daily_voting_account_activity')

  if (error) throw error
  const activity = data[0]
  if (!activity) throw new Error("Unable to load today's voting activity.")
  return {
    tboAddedToday: activity.tbo_added_today,
    tboUsedToday: activity.tbo_used_today,
    lineAddedToday: activity.line_added_today,
    lineUsedToday: activity.line_used_today,
  }
}

export async function refreshDailyLineVotes(): Promise<void> {
  const resetWindow = getManilaResetWindow(new Date())
  if (completedLineResetWindows.has(resetWindow)) return

  const pendingRequest = lineResetRequests.get(resetWindow)
  if (pendingRequest) {
    await pendingRequest
    return
  }

  const request = (async () => {
    const { error } = await requireSupabase().rpc('refresh_daily_line_votes')
    if (error) throw error

    for (const completedWindow of completedLineResetWindows) {
      if (completedWindow < resetWindow) {
        completedLineResetWindows.delete(completedWindow)
      }
    }
    completedLineResetWindows.add(resetWindow)
  })()
  lineResetRequests.set(resetWindow, request)

  try {
    await request
  } finally {
    if (lineResetRequests.get(resetWindow) === request) {
      lineResetRequests.delete(resetWindow)
    }
  }
}

function getManilaResetWindow(now: Date): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Manila',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now)
  const getPart = (type: 'year' | 'month' | 'day' | 'hour') =>
    Number(parts.find((part) => part.type === type)?.value)
  const year = getPart('year')
  const month = getPart('month')
  const day = getPart('day')
  const hour = getPart('hour')

  if (![year, month, day, hour].every(Number.isInteger)) {
    throw new Error('Unable to determine the Manila reset window.')
  }

  const resetDay = new Date(Date.UTC(year, month - 1, day - (hour < 1 ? 1 : 0)))
  return resetDay.toISOString().slice(0, 10)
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

export type AdminHistoryTable =
  'voting_account_vote_history' | 'voting_account_removal_history'

export function subscribeToAdminHistoryChanges(
  onChange: (changedTables: readonly AdminHistoryTable[]) => void,
  onStatusChange: (status: VotingAccountRealtimeStatus, error?: Error) => void,
): () => void {
  return subscribeToRealtimeChanges(
    'admin-history-data',
    ['voting_account_vote_history', 'voting_account_removal_history'],
    (tables) => {
      const historyTables = tables.filter(
        (table): table is AdminHistoryTable =>
          table === 'voting_account_vote_history' ||
          table === 'voting_account_removal_history',
      )
      onChange(historyTables)
    },
    onStatusChange,
  )
}

export function subscribeToDashboardVotingAccountChanges(
  onChange: () => void,
  onStatusChange: (status: VotingAccountRealtimeStatus, error?: Error) => void,
): () => void {
  return subscribeToRealtimeChanges(
    'dashboard-voting-account-data',
    ['voting_accounts', 'voting_account_submission_history'],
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

export interface RemovedVotingAccountPage {
  removals: RemovedVotingAccount[]
  totalCount: number
}

export async function listRemovedVotingAccountsPage(
  page: number,
  pageSize = REMOVAL_HISTORY_PAGE_SIZE,
): Promise<RemovedVotingAccountPage> {
  if (!Number.isSafeInteger(page) || page < 1) {
    throw new Error('Removed account history page must be a positive integer.')
  }
  if (!Number.isSafeInteger(pageSize) || pageSize < 1) {
    throw new Error('Removed account history page size must be a positive integer.')
  }

  const client = requireSupabase()
  const offset = (page - 1) * pageSize
  if (!Number.isSafeInteger(offset)) {
    throw new Error('Removed account history page is outside the supported range.')
  }

  const { data, count, error } = await client
    .from('voting_account_removal_history')
    .select('id, account_id, email, platform, removed_by_username, reason, removed_at', {
      count: 'exact',
    })
    .order('removed_at', { ascending: false })
    .order('id', { ascending: false })
    .range(offset, offset + pageSize - 1)

  if (error) throw error
  if (count === null) throw new Error('Unable to count removed account history.')
  return { removals: data, totalCount: count }
}

import { supabase } from '../lib/supabase'
import type { AccountPlatform } from '../types/dashboard'

export interface PersonalVotingHistoryEntry {
  id: string
  platform: AccountPlatform
  occurred_at: string
  status: 'voted' | 'removed'
  email: string | null
}

export interface VotingHistoryCursor {
  id: string
  occurred_at: string
}

export interface PersonalVotingHistoryPage {
  entries: PersonalVotingHistoryEntry[]
  hasMore: boolean
  nextCursor: VotingHistoryCursor | null
  todayCount?: number
}

export interface PersonalVotingHistoryPageRequest {
  platform?: AccountPlatform
  cursor?: VotingHistoryCursor | null
  includeTodayCount?: boolean
}

export const PERSONAL_VOTING_HISTORY_PAGE_SIZE = 50

function getManilaTodayRange(now: Date): { start: string; end: string } {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Manila',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now)
  const value = (type: 'year' | 'month' | 'day') =>
    Number(parts.find((part) => part.type === type)?.value)
  const year = value('year')
  const month = value('month')
  const day = value('day')
  if (![year, month, day].every(Number.isInteger)) {
    throw new Error('Unable to determine the Manila calendar date.')
  }

  const startDate = new Date(Date.UTC(year, month - 1, day, -8))
  return {
    start: startDate.toISOString(),
    end: new Date(startDate.getTime() + 24 * 60 * 60 * 1000).toISOString(),
  }
}

function isPersonalHistoryEntry(entry: {
  id: string | null
  platform: string | null
  occurred_at: string | null
  status: string | null
}): entry is {
  id: string
  platform: AccountPlatform
  occurred_at: string
  status: 'voted' | 'removed'
} {
  return (
    Boolean(entry.id) &&
    (entry.platform === 'tbo' || entry.platform === 'line') &&
    Boolean(entry.occurred_at) &&
    (entry.status === 'voted' || entry.status === 'removed')
  )
}

export async function listMyVotingHistoryPage({
  platform,
  cursor,
  includeTodayCount = false,
}: PersonalVotingHistoryPageRequest = {}): Promise<PersonalVotingHistoryPage> {
  if (!supabase) throw new Error('Supabase is not configured for this application.')

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser()
  if (userError) throw userError
  if (!user) throw new Error('Sign in to view your voting history.')

  let query = supabase
    .from('personal_voting_history')
    .select('id, platform, occurred_at, status, email')
    .order('occurred_at', { ascending: false })
    .order('id', { ascending: false })

  if (platform) query = query.eq('platform', platform)
  if (cursor) {
    query = query.or(
      `occurred_at.lt.${cursor.occurred_at},and(occurred_at.eq.${cursor.occurred_at},id.lt.${cursor.id})`,
    )
  }

  const pageQuery = query.range(0, PERSONAL_VOTING_HISTORY_PAGE_SIZE)
  const todayCountQuery = includeTodayCount
    ? (() => {
        const { start, end } = getManilaTodayRange(new Date())
        return supabase
          .from('personal_voting_history')
          .select('id', { count: 'exact', head: true })
          .eq('status', 'voted')
          .gte('occurred_at', start)
          .lt('occurred_at', end)
      })()
    : null
  const [pageResult, todayCountResult] = await Promise.all([pageQuery, todayCountQuery])

  if (pageResult.error) throw pageResult.error
  if (todayCountResult?.error) throw todayCountResult.error
  let todayCount: number | undefined
  if (todayCountResult) {
    if (todayCountResult.count === null) {
      throw new Error("Unable to count today's votes.")
    }
    todayCount = todayCountResult.count
  }

  const pageData = pageResult.data.slice(0, PERSONAL_VOTING_HISTORY_PAGE_SIZE)
  const entries = pageData.map((entry) => {
    if (!isPersonalHistoryEntry(entry)) {
      throw new Error('Personal voting history returned an invalid entry.')
    }
    return {
      id: entry.id,
      platform: entry.platform,
      occurred_at: entry.occurred_at,
      status: entry.status,
      email: entry.email,
    }
  })

  const lastEntry = entries.at(-1)
  return {
    entries,
    hasMore: pageResult.data.length > PERSONAL_VOTING_HISTORY_PAGE_SIZE,
    nextCursor:
      pageResult.data.length > PERSONAL_VOTING_HISTORY_PAGE_SIZE && lastEntry
        ? { id: lastEntry.id, occurred_at: lastEntry.occurred_at }
        : null,
    ...(todayCount !== undefined ? { todayCount } : {}),
  }
}

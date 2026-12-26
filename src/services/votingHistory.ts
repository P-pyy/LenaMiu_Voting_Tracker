import { supabase } from '../lib/supabase'
import type { AccountPlatform } from '../types/dashboard'

export interface PersonalVotingHistoryEntry {
  id: string
  platform: AccountPlatform
  occurred_at: string
  status: 'voted' | 'removed'
  email: string | null
}

export async function listMyVotingHistory(): Promise<PersonalVotingHistoryEntry[]> {
  if (!supabase) throw new Error('Supabase is not configured for this application.')

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser()
  if (userError) throw userError
  if (!user) throw new Error('Sign in to view your voting history.')

  const { data, error } = await supabase
    .from('personal_voting_history')
    .select('id, platform, occurred_at, status, email')
    .order('occurred_at', { ascending: false })

  if (error) throw error

  return data.map((entry) => {
    if (
      !entry.id ||
      !entry.platform ||
      !entry.occurred_at ||
      (entry.status !== 'voted' && entry.status !== 'removed')
    ) {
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
}

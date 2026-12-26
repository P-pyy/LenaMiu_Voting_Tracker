import { supabase } from '../lib/supabase'

export type RealtimeConnectionStatus = 'connected' | 'disconnected'
export type RealtimeTable =
  | 'profiles'
  | 'voter_registration_requests'
  | 'voting_accounts'
  | 'voting_account_totals'
  | 'voting_account_vote_history'
  | 'voting_account_submission_history'
  | 'voting_account_removal_history'
  | 'voting_account_submission_requests'
  | 'leaderboard_vote_baselines'
  | 'leaderboard_submission_baselines'

interface RealtimeFilter {
  table: RealtimeTable
  column: 'id'
  value: string
}

export function subscribeToRealtimeChanges(
  channelName: string,
  tables: readonly RealtimeTable[],
  onChange: () => void,
  onStatusChange: (status: RealtimeConnectionStatus, error?: Error) => void,
  filter?: RealtimeFilter,
): () => void {
  if (tables.length === 0) {
    throw new Error('At least one table is required for a Realtime subscription.')
  }

  let active = true
  const client = supabase
  if (!client) {
    queueMicrotask(() => {
      if (active) {
        onStatusChange(
          'disconnected',
          new Error('Supabase is not configured for this application.'),
        )
      }
    })
    return () => {
      active = false
    }
  }

  let changeTimer: ReturnType<typeof setTimeout> | undefined
  let channel = client.channel(channelName)
  for (const table of tables) {
    const configuration =
      filter?.table === table
        ? {
            event: '*' as const,
            schema: 'public',
            table,
            filter: `${filter.column}=eq.${filter.value}`,
          }
        : { event: '*' as const, schema: 'public', table }
    channel = channel.on('postgres_changes', configuration, () => {
      if (changeTimer) clearTimeout(changeTimer)
      changeTimer = setTimeout(() => {
        changeTimer = undefined
        if (active) onChange()
      }, 100)
    })
  }

  channel.subscribe((status, error) => {
    if (!active) return
    if (status === 'SUBSCRIBED') {
      onStatusChange('connected')
    } else if (
      status === 'CHANNEL_ERROR' ||
      status === 'TIMED_OUT' ||
      status === 'CLOSED'
    ) {
      onStatusChange(
        'disconnected',
        error instanceof Error
          ? error
          : new Error('The live data update connection failed.'),
      )
    }
  })

  return () => {
    active = false
    if (changeTimer) clearTimeout(changeTimer)
    void client.removeChannel(channel)
  }
}

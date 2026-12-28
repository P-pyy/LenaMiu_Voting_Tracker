import { supabase } from '../lib/supabase'

export type RealtimeConnectionStatus = 'connected' | 'reconnected' | 'disconnected'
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

interface RealtimeListener {
  onChange: (changedTables: readonly RealtimeTable[]) => void
  onStatusChange: (status: RealtimeConnectionStatus, error?: Error) => void
}

interface SharedRealtimeChannel {
  channel: ReturnType<NonNullable<typeof supabase>['channel']>
  listeners: Map<symbol, RealtimeListener>
  changedTables: Set<RealtimeTable>
  changeTimer: ReturnType<typeof setTimeout> | undefined
  active: boolean
  started: boolean
  hasConnected: boolean
  wasDisconnected: boolean
  lastError: Error | undefined
  releaseVersion: number
}

const sharedChannels = new Map<string, SharedRealtimeChannel>()

function getSubscriptionKey(
  tables: readonly RealtimeTable[],
  filter?: RealtimeFilter,
): string {
  const normalizedTables = [...new Set(tables)].sort()
  return JSON.stringify({
    tables: normalizedTables,
    filter: filter
      ? { table: filter.table, column: filter.column, value: filter.value }
      : null,
  })
}

export function subscribeToRealtimeChanges(
  channelName: string,
  tables: readonly RealtimeTable[],
  onChange: (changedTables: readonly RealtimeTable[]) => void,
  onStatusChange: (status: RealtimeConnectionStatus, error?: Error) => void,
  filter?: RealtimeFilter,
): () => void {
  if (tables.length === 0) {
    throw new Error('At least one table is required for a Realtime subscription.')
  }

  const client = supabase
  if (!client) {
    let active = true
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

  const normalizedTables = [...new Set(tables)]
  const key = getSubscriptionKey(normalizedTables, filter)
  let shared = sharedChannels.get(key)

  if (!shared) {
    const channel = client.channel(channelName)
    shared = {
      channel,
      listeners: new Map(),
      changedTables: new Set(),
      changeTimer: undefined,
      active: true,
      started: false,
      hasConnected: false,
      wasDisconnected: false,
      lastError: undefined,
      releaseVersion: 0,
    }
    sharedChannels.set(key, shared)

    for (const table of normalizedTables) {
      const configuration =
        filter?.table === table
          ? {
              event: '*' as const,
              schema: 'public',
              table,
              filter: `${filter.column}=eq.${filter.value}`,
            }
          : { event: '*' as const, schema: 'public', table }
      channel.on('postgres_changes', configuration, () => {
        if (!shared?.active || shared.listeners.size === 0) return
        shared.changedTables.add(table)
        if (shared.changeTimer) clearTimeout(shared.changeTimer)
        shared.changeTimer = setTimeout(() => {
          if (!shared?.active) return
          const changedTables = [...shared.changedTables]
          shared.changedTables.clear()
          shared.changeTimer = undefined
          for (const listener of shared.listeners.values()) {
            listener.onChange(changedTables)
          }
        }, 500)
      })
    }
  }

  const listenerId = Symbol(channelName)
  shared.listeners.set(listenerId, { onChange, onStatusChange })
  shared.releaseVersion += 1

  if (shared.lastError) {
    onStatusChange('disconnected', shared.lastError)
  } else if (shared.hasConnected) {
    onStatusChange('connected')
  }

  if (!shared.started) {
    shared.started = true
    shared.channel.subscribe((status, error) => {
      if (!shared?.active) return
      if (status === 'SUBSCRIBED') {
        const connectionStatus =
          shared.hasConnected && shared.wasDisconnected ? 'reconnected' : 'connected'
        shared.hasConnected = true
        shared.wasDisconnected = false
        shared.lastError = undefined
        for (const listener of shared.listeners.values()) {
          listener.onStatusChange(connectionStatus)
        }
      } else if (
        status === 'CHANNEL_ERROR' ||
        status === 'TIMED_OUT' ||
        status === 'CLOSED'
      ) {
        shared.wasDisconnected = true
        shared.lastError =
          error instanceof Error
            ? error
            : new Error('The live data update connection failed.')
        for (const listener of shared.listeners.values()) {
          listener.onStatusChange('disconnected', shared.lastError)
        }
      }
    })
  }

  return () => {
    if (!shared?.active || !shared.listeners.delete(listenerId)) return
    if (shared.listeners.size > 0) return

    const releaseVersion = ++shared.releaseVersion
    if (shared.changeTimer) clearTimeout(shared.changeTimer)
    shared.changeTimer = undefined
    shared.changedTables.clear()

    queueMicrotask(() => {
      if (
        !shared?.active ||
        shared.listeners.size > 0 ||
        releaseVersion !== shared.releaseVersion
      ) {
        return
      }
      shared.active = false
      sharedChannels.delete(key)
      void client.removeChannel(shared.channel)
    })
  }
}

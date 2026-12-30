import { supabase } from '../lib/supabase'

interface DashboardPresenceProfile {
  id: string
  x_username: string
}

type PresencePayload = Record<string, unknown> & { profile_id?: string }
type PresenceMembersListener = (memberIds: Set<string>) => void
type PresenceErrorListener = (error?: Error) => void
type PresenceChannel = ReturnType<NonNullable<typeof supabase>['channel']>

interface PresenceListener {
  onMembersChange: PresenceMembersListener
  onError: PresenceErrorListener
}

interface SharedPresenceChannel {
  channel: PresenceChannel
  profile: DashboardPresenceProfile
  listeners: Map<symbol, PresenceListener>
  memberIds: Set<string>
  syncTimer: ReturnType<typeof setTimeout> | undefined
  active: boolean
  connected: boolean
  tracked: boolean
  trackRequest: Promise<void> | undefined
  connectionVersion: number
  releaseVersion: number
}

const presenceChannels = new Map<string, SharedPresenceChannel>()

function areSetsEqual(left: Set<string>, right: Set<string>): boolean {
  return left.size === right.size && [...left].every((value) => right.has(value))
}

function notifyPresenceError(shared: SharedPresenceChannel, error?: Error): void {
  for (const listener of shared.listeners.values()) listener.onError(error)
}

function trackProfile(shared: SharedPresenceChannel): void {
  if (
    !shared.active ||
    shared.listeners.size === 0 ||
    !shared.connected ||
    shared.tracked ||
    shared.trackRequest
  ) {
    return
  }

  const profile = shared.profile
  const connectionVersion = shared.connectionVersion
  shared.trackRequest = shared.channel
    .track({ profile_id: profile.id, username: profile.x_username })
    .then((status) => {
      if (status !== 'ok') {
        throw new Error(`Unable to publish online presence (${status}).`)
      }
      if (
        shared.active &&
        shared.connected &&
        shared.connectionVersion === connectionVersion
      ) {
        shared.tracked = true
      }
    })
    .catch((error: unknown) => {
      shared.tracked = false
      notifyPresenceError(
        shared,
        error instanceof Error ? error : new Error('Unable to publish online presence.'),
      )
    })
    .finally(() => {
      shared.trackRequest = undefined
      if (
        shared.active &&
        shared.connected &&
        !shared.tracked &&
        shared.connectionVersion !== connectionVersion
      ) {
        trackProfile(shared)
      }
    })
}

function createPresenceChannel(
  profile: DashboardPresenceProfile,
): SharedPresenceChannel | undefined {
  const client = supabase
  if (!client) return undefined

  const channel = client.channel('active-members-dashboard', {
    config: { presence: { key: profile.id } },
  })
  const shared: SharedPresenceChannel = {
    channel,
    profile,
    listeners: new Map(),
    memberIds: new Set(),
    syncTimer: undefined,
    active: true,
    connected: false,
    tracked: false,
    trackRequest: undefined,
    connectionVersion: 0,
    releaseVersion: 0,
  }
  presenceChannels.set(profile.id, shared)

  channel.on('presence', { event: 'sync' }, () => {
    if (!shared.active || shared.listeners.size === 0) return
    if (shared.syncTimer) clearTimeout(shared.syncTimer)
    shared.syncTimer = setTimeout(() => {
      shared.syncTimer = undefined
      if (!shared.active) return

      const nextMemberIds = new Set<string>()
      const state = channel.presenceState<PresencePayload>()
      for (const entries of Object.values(state)) {
        for (const entry of entries) {
          if (entry.profile_id) nextMemberIds.add(entry.profile_id)
        }
      }
      if (areSetsEqual(shared.memberIds, nextMemberIds)) return

      shared.memberIds = nextMemberIds
      for (const listener of shared.listeners.values()) {
        listener.onMembersChange(new Set(nextMemberIds))
      }
    }, 500)
  })

  channel.subscribe((status, error) => {
    if (!shared.active) return
    if (status === 'SUBSCRIBED') {
      if (!shared.connected) shared.connectionVersion += 1
      shared.connected = true
      notifyPresenceError(shared)
      trackProfile(shared)
    } else if (
      status === 'CHANNEL_ERROR' ||
      status === 'TIMED_OUT' ||
      status === 'CLOSED'
    ) {
      shared.connected = false
      shared.tracked = false
      shared.connectionVersion += 1
      notifyPresenceError(
        shared,
        error instanceof Error
          ? error
          : new Error('The online-member connection failed.'),
      )
    }
  })

  return shared
}

export function subscribeToDashboardPresence(
  profile: DashboardPresenceProfile,
  onMembersChange: PresenceMembersListener,
  onError?: PresenceErrorListener,
): () => void {
  let shared = presenceChannels.get(profile.id)
  if (!shared) shared = createPresenceChannel(profile)

  if (!shared) {
    let active = true
    queueMicrotask(() => {
      if (active) onError?.(new Error('Supabase is not configured for this application.'))
    })
    return () => {
      active = false
    }
  }

  const usernameChanged = shared.profile.x_username !== profile.x_username
  shared.profile = profile
  const listenerId = Symbol(profile.id)
  shared.listeners.set(listenerId, { onMembersChange, onError: onError ?? (() => {}) })
  shared.releaseVersion += 1

  if (shared.memberIds.size > 0) onMembersChange(new Set(shared.memberIds))
  if (shared.connected) {
    notifyPresenceError(shared)
    if (usernameChanged && shared.tracked) shared.tracked = false
    trackProfile(shared)
  }

  return () => {
    if (!shared?.active || !shared.listeners.delete(listenerId)) return
    if (shared.listeners.size > 0) return

    const releaseVersion = ++shared.releaseVersion
    if (shared.syncTimer) clearTimeout(shared.syncTimer)
    shared.syncTimer = undefined

    queueMicrotask(() => {
      if (
        !shared?.active ||
        shared.listeners.size > 0 ||
        releaseVersion !== shared.releaseVersion
      ) {
        return
      }
      const wasTracked = shared.tracked
      shared.active = false
      shared.connected = false
      shared.tracked = false
      presenceChannels.delete(profile.id)
      if (wasTracked) {
        void shared.channel
          .untrack()
          .then(() => supabase?.removeChannel(shared.channel))
          .catch(() => supabase?.removeChannel(shared.channel))
      } else {
        void supabase?.removeChannel(shared.channel)
      }
    })
  }
}

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { subscribeToDashboardPresence } from './dashboardPresence'

const presenceHarness = vi.hoisted(() => {
  let statusHandler: ((status: string, error?: Error) => void) | null = null
  let syncHandler: (() => void) | null = null
  const state: Record<string, Array<{ profile_id?: string }>> = {}
  const channel = {
    on: vi.fn((_type: string, _filter: object, callback: () => void) => {
      syncHandler = callback
      return channel
    }),
    presenceState: vi.fn(() => state),
    subscribe: vi.fn((callback: (status: string, error?: Error) => void) => {
      statusHandler = callback
      return channel
    }),
    track: vi.fn().mockResolvedValue('ok'),
    untrack: vi.fn().mockResolvedValue('ok'),
  }

  return {
    channel,
    channelFactory: vi.fn(() => channel),
    getStatusHandler: () => statusHandler,
    getSyncHandler: () => syncHandler,
    removeChannel: vi.fn().mockResolvedValue('ok'),
    state,
  }
})

vi.mock('../lib/supabase', () => ({
  supabase: {
    channel: presenceHarness.channelFactory,
    removeChannel: presenceHarness.removeChannel,
  },
}))

describe('subscribeToDashboardPresence', () => {
  let cleanups: Array<() => void>

  beforeEach(() => {
    vi.clearAllMocks()
    for (const key of Object.keys(presenceHarness.state)) {
      delete presenceHarness.state[key]
    }
    cleanups = []
    vi.useFakeTimers()
  })

  afterEach(async () => {
    cleanups.forEach((cleanup) => cleanup())
    await Promise.resolve()
    await Promise.resolve()
    vi.useRealTimers()
  })

  it('shares a channel and track operation, publishes sync state, and cleans up after the last listener', async () => {
    const firstChange = vi.fn()
    const secondChange = vi.fn()
    const firstError = vi.fn()
    const secondError = vi.fn()
    const profile = { id: 'member-1', x_username: 'member' }
    const firstUnsubscribe = subscribeToDashboardPresence(
      profile,
      firstChange,
      firstError,
    )
    const secondUnsubscribe = subscribeToDashboardPresence(
      profile,
      secondChange,
      secondError,
    )
    cleanups.push(firstUnsubscribe, secondUnsubscribe)

    expect(presenceHarness.channelFactory).toHaveBeenCalledOnce()
    expect(presenceHarness.channel.on).toHaveBeenCalledOnce()
    presenceHarness.getStatusHandler()?.('SUBSCRIBED')
    presenceHarness.getStatusHandler()?.('SUBSCRIBED')
    expect(presenceHarness.channel.track).toHaveBeenCalledOnce()
    await Promise.resolve()
    await Promise.resolve()
    await vi.waitFor(() => expect(firstError).toHaveBeenLastCalledWith(undefined))

    presenceHarness.state['member-2'] = [{ profile_id: 'member-2' }]
    presenceHarness.getSyncHandler()?.()
    vi.advanceTimersByTime(500)
    expect(firstChange).toHaveBeenCalledWith(new Set(['member-2']))
    expect(secondChange).toHaveBeenCalledWith(new Set(['member-2']))

    firstUnsubscribe()
    await Promise.resolve()
    expect(presenceHarness.removeChannel).not.toHaveBeenCalled()

    secondUnsubscribe()
    await Promise.resolve()
    await Promise.resolve()
    expect(presenceHarness.channel.untrack).toHaveBeenCalledOnce()
    expect(presenceHarness.removeChannel).toHaveBeenCalledOnce()
  })

  it('retracks once after reconnection but not for repeated connected statuses', async () => {
    const unsubscribe = subscribeToDashboardPresence(
      { id: 'member-1', x_username: 'member' },
      vi.fn(),
      vi.fn(),
    )
    cleanups.push(unsubscribe)

    presenceHarness.getStatusHandler()?.('SUBSCRIBED')
    await vi.waitFor(() => expect(presenceHarness.channel.track).toHaveBeenCalledOnce())
    presenceHarness.getStatusHandler()?.('SUBSCRIBED')
    expect(presenceHarness.channel.track).toHaveBeenCalledOnce()

    presenceHarness.getStatusHandler()?.('CHANNEL_ERROR', new Error('offline'))
    presenceHarness.getStatusHandler()?.('SUBSCRIBED')
    await vi.waitFor(() => expect(presenceHarness.channel.track).toHaveBeenCalledTimes(2))
  })
})

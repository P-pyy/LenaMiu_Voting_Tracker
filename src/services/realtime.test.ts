import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { subscribeToRealtimeChanges } from './realtime'

const realtimeHarness = vi.hoisted(() => {
  const changeHandlers: Array<() => void> = []
  let statusHandler: ((status: string, error?: Error) => void) | null = null
  const channel: {
    on: ReturnType<typeof vi.fn>
    subscribe: ReturnType<typeof vi.fn>
  } = {
    on: vi.fn(),
    subscribe: vi.fn(),
  }

  channel.on.mockImplementation(
    (_event: string, _filter: object, callback: () => void) => {
      changeHandlers.push(callback)
      return channel
    },
  )
  channel.subscribe.mockImplementation(
    (callback: (status: string, error?: Error) => void) => {
      statusHandler = callback
      return channel
    },
  )

  return {
    changeHandlers,
    channel,
    channelFactory: vi.fn(() => channel),
    getStatusHandler: () => statusHandler,
    removeChannel: vi.fn(),
  }
})

vi.mock('../lib/supabase', () => ({
  supabase: {
    channel: realtimeHarness.channelFactory,
    removeChannel: realtimeHarness.removeChannel,
  },
}))

describe('subscribeToRealtimeChanges', () => {
  let cleanups: Array<() => void>

  beforeEach(() => {
    vi.clearAllMocks()
    realtimeHarness.changeHandlers.length = 0
    cleanups = []
    vi.useFakeTimers()
  })

  afterEach(async () => {
    cleanups.forEach((cleanup) => cleanup())
    await Promise.resolve()
    vi.useRealTimers()
  })

  it('subscribes to source tables, batches changed tables, and distinguishes reconnects', () => {
    const onChange = vi.fn()
    const onStatusChange = vi.fn()
    const unsubscribe = subscribeToRealtimeChanges(
      'test-live-data',
      ['voting_accounts', 'profiles'],
      onChange,
      onStatusChange,
      { table: 'profiles', column: 'id', value: 'member-1' },
    )
    cleanups.push(unsubscribe)

    expect(realtimeHarness.channelFactory).toHaveBeenCalledWith('test-live-data')
    expect(realtimeHarness.channel.on).toHaveBeenNthCalledWith(
      1,
      'postgres_changes',
      { event: '*', schema: 'public', table: 'voting_accounts' },
      expect.any(Function),
    )
    expect(realtimeHarness.channel.on).toHaveBeenNthCalledWith(
      2,
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'profiles',
        filter: 'id=eq.member-1',
      },
      expect.any(Function),
    )

    realtimeHarness.getStatusHandler()?.('SUBSCRIBED')
    expect(onStatusChange).toHaveBeenLastCalledWith('connected')
    realtimeHarness.getStatusHandler()?.('CHANNEL_ERROR', new Error('offline'))
    realtimeHarness.getStatusHandler()?.('SUBSCRIBED')
    expect(onStatusChange).toHaveBeenLastCalledWith('reconnected')

    realtimeHarness.changeHandlers[0]?.()
    realtimeHarness.changeHandlers[1]?.()
    vi.advanceTimersByTime(500)
    expect(onChange).toHaveBeenCalledOnce()
    expect(onChange).toHaveBeenCalledWith(['voting_accounts', 'profiles'])
  })

  it('shares an identical active channel and retains it until the last listener leaves', async () => {
    const firstChange = vi.fn()
    const secondChange = vi.fn()
    const firstUnsubscribe = subscribeToRealtimeChanges(
      'first-channel-name',
      ['profiles', 'voting_accounts'],
      firstChange,
      vi.fn(),
    )
    const secondUnsubscribe = subscribeToRealtimeChanges(
      'second-channel-name',
      ['voting_accounts', 'profiles'],
      secondChange,
      vi.fn(),
    )
    cleanups.push(firstUnsubscribe, secondUnsubscribe)

    expect(realtimeHarness.channelFactory).toHaveBeenCalledOnce()
    expect(realtimeHarness.channel.on).toHaveBeenCalledTimes(2)
    realtimeHarness.changeHandlers[0]?.()
    vi.advanceTimersByTime(500)
    expect(firstChange).toHaveBeenCalledOnce()
    expect(secondChange).toHaveBeenCalledOnce()

    firstUnsubscribe()
    await Promise.resolve()
    expect(realtimeHarness.removeChannel).not.toHaveBeenCalled()

    secondUnsubscribe()
    await Promise.resolve()
    expect(realtimeHarness.removeChannel).toHaveBeenCalledOnce()
  })

  it('keeps different row filters isolated and cancels pending change callbacks on cleanup', async () => {
    const onChange = vi.fn()
    const unsubscribe = subscribeToRealtimeChanges(
      'filtered-profile',
      ['profiles'],
      onChange,
      vi.fn(),
      { table: 'profiles', column: 'id', value: 'member-1' },
    )
    cleanups.push(unsubscribe)
    realtimeHarness.changeHandlers[0]?.()
    unsubscribe()
    await Promise.resolve()
    vi.advanceTimersByTime(500)

    expect(onChange).not.toHaveBeenCalled()
    expect(realtimeHarness.removeChannel).toHaveBeenCalledOnce()
  })
})

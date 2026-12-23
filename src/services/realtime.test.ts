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
  beforeEach(() => {
    vi.clearAllMocks()
    realtimeHarness.changeHandlers.length = 0
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('subscribes to each source table, debounces changes, and removes its channel', () => {
    const onChange = vi.fn()
    const onStatusChange = vi.fn()
    const unsubscribe = subscribeToRealtimeChanges(
      'test-live-data',
      ['voting_accounts', 'profiles'],
      onChange,
      onStatusChange,
      { table: 'profiles', column: 'id', value: 'member-1' },
    )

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
    expect(onStatusChange).toHaveBeenCalledWith('connected')

    realtimeHarness.changeHandlers[0]?.()
    realtimeHarness.changeHandlers[1]?.()
    vi.advanceTimersByTime(100)
    expect(onChange).toHaveBeenCalledOnce()

    unsubscribe()
    expect(realtimeHarness.removeChannel).toHaveBeenCalledWith(realtimeHarness.channel)
  })
})

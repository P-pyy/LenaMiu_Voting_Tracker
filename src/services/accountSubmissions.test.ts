import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  listAccountSubmissionBatches,
  subscribeToAccountSubmissionChanges,
} from './accountSubmissions'

const realtimeHarness = vi.hoisted(() => ({
  subscribeToRealtimeChanges: vi.fn(() => vi.fn()),
}))
const supabaseMock = vi.hoisted(() => ({ rpc: vi.fn() }))

vi.mock('../lib/supabase', () => ({ supabase: supabaseMock }))
vi.mock('./realtime', () => ({
  subscribeToRealtimeChanges: realtimeHarness.subscribeToRealtimeChanges,
}))

describe('subscribeToAccountSubmissionChanges', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('listens only to submission requests because batch statuses come from that table', () => {
    const onChange = vi.fn()
    const onStatusChange = vi.fn()

    subscribeToAccountSubmissionChanges(onChange, onStatusChange)

    expect(realtimeHarness.subscribeToRealtimeChanges).toHaveBeenCalledWith(
      'account-submission-data',
      ['voting_account_submission_requests'],
      onChange,
      onStatusChange,
    )
  })
})

describe('listAccountSubmissionBatches', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('deduplicates simultaneous batch requests without retaining a cache', async () => {
    let resolveRequest: ((result: { data: []; error: null }) => void) | undefined
    const pendingRequest = new Promise<{ data: []; error: null }>((resolve) => {
      resolveRequest = resolve
    })
    supabaseMock.rpc.mockReturnValue(pendingRequest)

    const firstRequest = listAccountSubmissionBatches()
    const overlappingRequest = listAccountSubmissionBatches()
    expect(supabaseMock.rpc).toHaveBeenCalledTimes(1)
    expect(supabaseMock.rpc).toHaveBeenCalledWith(
      'list_voting_account_submission_batches',
    )

    resolveRequest?.({ data: [], error: null })
    await expect(Promise.all([firstRequest, overlappingRequest])).resolves.toEqual([
      [],
      [],
    ])

    supabaseMock.rpc.mockResolvedValue({ data: [], error: null })
    await expect(listAccountSubmissionBatches()).resolves.toEqual([])
    expect(supabaseMock.rpc).toHaveBeenCalledTimes(2)
  })
})

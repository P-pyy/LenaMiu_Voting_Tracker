import { beforeEach, describe, expect, it, vi } from 'vitest'
import { subscribeToAccountSubmissionChanges } from './accountSubmissions'

const realtimeHarness = vi.hoisted(() => ({
  subscribeToRealtimeChanges: vi.fn(() => vi.fn()),
}))

vi.mock('../lib/supabase', () => ({ supabase: {} }))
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

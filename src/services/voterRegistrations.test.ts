import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  listPendingVoterRegistrations,
  removePendingVoterRegistration,
} from './voterRegistrations'

const supabaseMock = vi.hoisted(() => ({
  from: vi.fn(),
  requestsSelect: vi.fn(),
  requestsEq: vi.fn(),
  requestsOrder: vi.fn(),
  profilesSelect: vi.fn(),
  rpc: vi.fn(),
}))

vi.mock('../lib/supabase', () => ({
  supabase: {
    from: supabaseMock.from,
    rpc: supabaseMock.rpc,
  },
}))

vi.mock('./realtime', () => ({
  subscribeToRealtimeChanges: vi.fn(),
}))

describe('listPendingVoterRegistrations', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('omits pending registrations whose usernames already have profiles', async () => {
    const pendingRequests = [
      {
        id: 'existing-request',
        x_username: 'existing_voter',
        gumberbear_answer: 'Since 2021',
        created_at: '2026-12-23T00:00:00.000Z',
      },
      {
        id: 'new-request',
        x_username: 'new_voter',
        gumberbear_answer: 'Since 2022',
        created_at: '2026-12-24T00:00:00.000Z',
      },
    ]
    const requestQuery = {
      select: supabaseMock.requestsSelect,
      eq: supabaseMock.requestsEq,
      order: supabaseMock.requestsOrder,
    }
    const profilesQuery = { select: supabaseMock.profilesSelect }
    supabaseMock.from.mockImplementation((table: string) =>
      table === 'voter_registration_requests' ? requestQuery : profilesQuery,
    )
    supabaseMock.requestsSelect.mockReturnValue(requestQuery)
    supabaseMock.requestsEq.mockReturnValue(requestQuery)
    supabaseMock.requestsOrder.mockResolvedValue({
      data: pendingRequests,
      error: null,
    })
    supabaseMock.profilesSelect.mockResolvedValue({
      data: [{ x_username: 'existing_voter' }],
      error: null,
    })

    await expect(listPendingVoterRegistrations()).resolves.toEqual([pendingRequests[1]])
    expect(supabaseMock.from).toHaveBeenCalledWith('voter_registration_requests')
    expect(supabaseMock.from).toHaveBeenCalledWith('profiles')
    expect(supabaseMock.requestsOrder).toHaveBeenCalledWith('created_at', {
      ascending: false,
    })
    expect(supabaseMock.profilesSelect).toHaveBeenCalledWith('x_username')
  })
})

describe('removePendingVoterRegistration', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('requests the admin-only database action for the selected pending request', async () => {
    supabaseMock.rpc.mockResolvedValue({ error: null })

    await expect(removePendingVoterRegistration('request-1')).resolves.toBeUndefined()

    expect(supabaseMock.rpc).toHaveBeenCalledWith(
      'delete_pending_voter_registration_request',
      { p_request_id: 'request-1' },
    )
  })
})

import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AccountSubmissionRequest } from '../../types/dashboard'
import PendingAccountSubmissions from './PendingAccountSubmissions'

const accountSubmissionsMock = vi.hoisted(() => ({
  approveAccountRequest: vi.fn(),
  listPendingAccountSubmissionRequests: vi.fn(),
  rejectAccountRequest: vi.fn(),
  subscribeToAccountSubmissionChanges: vi.fn(() => vi.fn()),
}))

vi.mock('../../services/accountSubmissions', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('../../services/accountSubmissions')>()
  return { ...actual, ...accountSubmissionsMock }
})

const request: AccountSubmissionRequest = {
  id: 'request-1',
  submitted_by: 'member-1',
  submitter_name: 'team_member',
  email: 'account@example.com',
  platform: 'line',
  notes: '',
  status: 'pending',
  created_at: '2026-12-25T10:00:00.000Z',
  reviewed_by: null,
  reviewed_at: null,
  voting_account_id: null,
}

describe('PendingAccountSubmissions', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    accountSubmissionsMock.listPendingAccountSubmissionRequests.mockResolvedValue([])
    accountSubmissionsMock.approveAccountRequest.mockResolvedValue(undefined)
    accountSubmissionsMock.rejectAccountRequest.mockResolvedValue(undefined)
  })

  it('lets an admin approve a pending account request', async () => {
    const user = userEvent.setup()
    accountSubmissionsMock.listPendingAccountSubmissionRequests
      .mockResolvedValueOnce([request])
      .mockResolvedValue([])
    render(<PendingAccountSubmissions />)

    const row = await screen.findByRole('row', { name: /account@example\.com/ })
    expect(within(row).getByText('@team_member')).toBeInTheDocument()
    await user.click(within(row).getByRole('button', { name: 'Approve' }))

    expect(accountSubmissionsMock.approveAccountRequest).toHaveBeenCalledWith('request-1')
    expect(
      await screen.findByText(
        'account@example.com approved and added to voting accounts.',
      ),
    ).toBeInTheDocument()
  })

  it('lets an admin reject a pending account request', async () => {
    const user = userEvent.setup()
    accountSubmissionsMock.listPendingAccountSubmissionRequests.mockResolvedValue([
      request,
    ])
    render(<PendingAccountSubmissions />)

    const row = await screen.findByRole('row', { name: /account@example\.com/ })
    await user.click(within(row).getByRole('button', { name: 'Reject' }))

    expect(accountSubmissionsMock.rejectAccountRequest).toHaveBeenCalledWith('request-1')
    expect(await screen.findByText('account@example.com rejected.')).toBeInTheDocument()
  })
})

import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AccountSubmissionBatch } from '../../types/dashboard'
import PendingAccountSubmissions from './PendingAccountSubmissions'

const accountSubmissionsMock = vi.hoisted(() => {
  const harness = {
    approveAccountSubmissionBatch: vi.fn(),
    listAccountSubmissionBatches: vi.fn(),
    onChange: null as null | (() => void),
    onStatusChange: null as
      | null
      | ((status: 'connected' | 'reconnected' | 'disconnected', error?: Error) => void),
    rejectAccountSubmissionBatch: vi.fn(),
    subscribeToAccountSubmissionChanges: vi.fn(
      (
        onChange: () => void,
        onStatusChange: (
          status: 'connected' | 'reconnected' | 'disconnected',
          error?: Error,
        ) => void,
      ) => {
        harness.onChange = onChange
        harness.onStatusChange = onStatusChange
        return vi.fn()
      },
    ),
  }
  return harness
})

vi.mock('../../services/accountSubmissions', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('../../services/accountSubmissions')>()
  return { ...actual, ...accountSubmissionsMock }
})

const batch: AccountSubmissionBatch = {
  submission_batch_id: 'batch-1',
  submitter_name: 'team_member',
  platform: 'line',
  created_at: '2026-12-25T10:00:00.000Z',
  total_accounts: 3,
  pending_accounts: 2,
  approved_accounts: 1,
  rejected_accounts: 0,
  approved_by_admins: [],
  rejected_by_admins: [],
  pending_availability_accounts: 0,
  next_availability_at: null,
}

describe('PendingAccountSubmissions', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    accountSubmissionsMock.onChange = null
    accountSubmissionsMock.onStatusChange = null
    accountSubmissionsMock.listAccountSubmissionBatches.mockResolvedValue([])
    accountSubmissionsMock.approveAccountSubmissionBatch.mockResolvedValue(2)
    accountSubmissionsMock.rejectAccountSubmissionBatch.mockResolvedValue(2)
  })

  it('shows batch details without exposing submitted email addresses', async () => {
    accountSubmissionsMock.listAccountSubmissionBatches.mockResolvedValue([batch])
    render(<PendingAccountSubmissions />)

    const row = await screen.findByRole('row', { name: /team_member/ })

    expect(within(row).getByText('3 submitted (2 pending)')).toBeInTheDocument()
    expect(within(row).getByText('LINE')).toBeInTheDocument()
    expect(
      within(row).getByRole('button', {
        name: 'Accept all pending accounts from @team_member',
      }),
    ).toBeInTheDocument()
    expect(
      within(row).getByRole('button', {
        name: 'Reject all pending accounts from @team_member',
      }),
    ).toBeInTheDocument()
    expect(screen.queryByText(/@example\.com/)).not.toBeInTheDocument()
  })

  it('accepts all pending accounts in a submission batch', async () => {
    const user = userEvent.setup()
    accountSubmissionsMock.listAccountSubmissionBatches
      .mockResolvedValueOnce([batch])
      .mockResolvedValue([])
    render(<PendingAccountSubmissions />)

    const row = await screen.findByRole('row', { name: /team_member/ })
    await user.click(
      within(row).getByRole('button', {
        name: 'Accept all pending accounts from @team_member',
      }),
    )

    expect(accountSubmissionsMock.approveAccountSubmissionBatch).toHaveBeenCalledWith(
      'batch-1',
    )
    expect(
      await screen.findByText(
        'Accepted. These accounts appear on the dashboard 60 minutes after approval.',
      ),
    ).toBeInTheDocument()
  })

  it('rejects all pending accounts in a submission batch', async () => {
    const user = userEvent.setup()
    accountSubmissionsMock.listAccountSubmissionBatches.mockResolvedValue([batch])
    render(<PendingAccountSubmissions />)

    const row = await screen.findByRole('row', { name: /team_member/ })
    await user.click(
      within(row).getByRole('button', {
        name: 'Reject all pending accounts from @team_member',
      }),
    )

    expect(accountSubmissionsMock.rejectAccountSubmissionBatch).toHaveBeenCalledWith(
      'batch-1',
    )
    expect(
      await screen.findByText(
        'Rejected all 2 pending accounts submitted by @team_member.',
      ),
    ).toBeInTheDocument()
  })

  it('does not let an older request replace data from a newer Realtime refresh', async () => {
    let resolveInitial: ((result: AccountSubmissionBatch[]) => void) | undefined
    accountSubmissionsMock.listAccountSubmissionBatches
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveInitial = resolve
          }),
      )
      .mockResolvedValueOnce([batch])

    render(<PendingAccountSubmissions />)
    await act(async () => {
      accountSubmissionsMock.onChange?.()
    })

    expect(await screen.findByRole('row', { name: /team_member/ })).toBeInTheDocument()
    await act(async () => {
      resolveInitial?.([])
    })

    expect(screen.getByRole('row', { name: /team_member/ })).toBeInTheDocument()
  })

  it('does not refetch on initial connection but reloads after reconnecting', async () => {
    render(<PendingAccountSubmissions />)
    await screen.findByText('There are no pending account submissions.')
    expect(accountSubmissionsMock.listAccountSubmissionBatches).toHaveBeenCalledOnce()

    accountSubmissionsMock.onStatusChange?.('connected')
    expect(accountSubmissionsMock.listAccountSubmissionBatches).toHaveBeenCalledOnce()

    accountSubmissionsMock.onStatusChange?.('reconnected')
    await vi.waitFor(() =>
      expect(accountSubmissionsMock.listAccountSubmissionBatches).toHaveBeenCalledTimes(
        2,
      ),
    )
  })
})

import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { PendingVoterRegistration } from '../../types/dashboard'
import PendingMemberApprovals from './PendingMemberApprovals'
import {
  listPendingVoterRegistrations,
  verifyVoterRegistration,
} from '../../services/voterRegistrations'

vi.mock('../../services/voterRegistrations', () => ({
  listPendingVoterRegistrations: vi.fn(),
  subscribeToPendingVoterRegistrationChanges: vi.fn(() => vi.fn()),
  verifyVoterRegistration: vi.fn(),
}))

const pendingVoter: PendingVoterRegistration = {
  id: 'request-1',
  x_username: 'new_voter',
  gumberbear_answer: 'Since 2021',
  created_at: '2026-12-23T00:00:00.000Z',
}

describe('PendingMemberApprovals', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(listPendingVoterRegistrations).mockResolvedValue([pendingVoter])
    vi.mocked(verifyVoterRegistration).mockResolvedValue(undefined)
  })

  it('creates an approved account after an administrator sets its security code', async () => {
    const user = userEvent.setup()
    render(<PendingMemberApprovals />)

    expect(await screen.findByText('@new_voter')).toBeInTheDocument()
    await user.type(
      screen.getByLabelText('Security code for @new_voter'),
      'private-security-code',
    )
    await user.click(screen.getByRole('button', { name: 'Verify & create account' }))

    expect(verifyVoterRegistration).toHaveBeenCalledWith(
      'request-1',
      'private-security-code',
    )
    expect(
      await screen.findByText('No voter registrations need approval.'),
    ).toBeInTheDocument()
  })

  it('requires a security code before calling the verification function', async () => {
    const user = userEvent.setup()
    render(<PendingMemberApprovals />)

    await screen.findByText('@new_voter')
    await user.type(screen.getByLabelText('Security code for @new_voter'), 'too-short')
    await user.click(screen.getByRole('button', { name: 'Verify & create account' }))

    expect(verifyVoterRegistration).not.toHaveBeenCalled()
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Enter a security code with at least 12 characters.',
    )
  })
})

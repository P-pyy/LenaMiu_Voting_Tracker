import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { PendingVoterRegistration } from '../../types/dashboard'
import PendingMemberApprovals from './PendingMemberApprovals'
import {
  listPendingVoterRegistrations,
  removePendingVoterRegistration,
  verifyVoterRegistration,
} from '../../services/voterRegistrations'

vi.mock('../../services/voterRegistrations', () => ({
  listPendingVoterRegistrations: vi.fn(),
  removePendingVoterRegistration: vi.fn(),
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
    vi.mocked(removePendingVoterRegistration).mockResolvedValue(undefined)
    vi.mocked(verifyVoterRegistration).mockResolvedValue(undefined)
  })

  it('creates an approved account after an administrator sets its password', async () => {
    const user = userEvent.setup()
    render(<PendingMemberApprovals />)

    expect(await screen.findByText('@new_voter')).toBeInTheDocument()
    await user.type(
      screen.getByLabelText('Password for @new_voter'),
      'private-password-value',
    )
    const createAccountButton = screen.getByRole('button', {
      name: 'Create account',
    })
    expect(createAccountButton.querySelector('svg')).not.toBeInTheDocument()
    await user.click(createAccountButton)

    expect(verifyVoterRegistration).toHaveBeenCalledWith(
      'request-1',
      'private-password-value',
    )
    expect(
      await screen.findByText('No voter registrations need approval.'),
    ).toBeInTheDocument()
  })

  it('shows newest registrations first with relative registration ages', async () => {
    const newerRegistration: PendingVoterRegistration = {
      ...pendingVoter,
      id: 'request-new',
      x_username: 'newest_voter',
      created_at: new Date(Date.now() - 15 * 60_000).toISOString(),
    }
    const olderRegistration: PendingVoterRegistration = {
      ...pendingVoter,
      id: 'request-old',
      x_username: 'older_voter',
      created_at: new Date(Date.now() - 2 * 60 * 60_000).toISOString(),
    }
    vi.mocked(listPendingVoterRegistrations).mockResolvedValue([
      newerRegistration,
      olderRegistration,
    ])
    render(<PendingMemberApprovals />)

    const registrationList = await screen.findByRole('region', {
      name: 'Pending voter registrations',
    })
    const usernames = within(registrationList)
      .getAllByText(/^@/)
      .map((username) => username.textContent)

    expect(usernames.slice(0, 2)).toEqual(['@newest_voter', '@older_voter'])
    expect(within(registrationList).getByText('15 minutes ago')).toBeInTheDocument()
    expect(within(registrationList).getByText('2 hours ago')).toBeInTheDocument()
  })

  it('requires a password before calling the verification function', async () => {
    const user = userEvent.setup()
    render(<PendingMemberApprovals />)

    await screen.findByText('@new_voter')
    await user.type(screen.getByLabelText('Password for @new_voter'), 'too-short')
    await user.click(screen.getByRole('button', { name: 'Create account' }))

    expect(verifyVoterRegistration).not.toHaveBeenCalled()
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Enter a password with at least 12 characters.',
    )
  })

  it('reveals and hides the password when the visibility control is toggled', async () => {
    const user = userEvent.setup()
    render(<PendingMemberApprovals />)

    const passwordInput = await screen.findByLabelText('Password for @new_voter')
    expect(passwordInput).toHaveAttribute('type', 'password')

    await user.type(passwordInput, 'private-password-value')
    await user.click(screen.getByRole('button', { name: 'Show password for @new_voter' }))
    expect(passwordInput).toHaveAttribute('type', 'text')

    await user.click(screen.getByRole('button', { name: 'Hide password for @new_voter' }))
    expect(passwordInput).toHaveAttribute('type', 'password')
  })

  it('removes a pending registration after administrator confirmation', async () => {
    const user = userEvent.setup()
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true)
    render(<PendingMemberApprovals />)

    await screen.findByText('@new_voter')
    await user.click(screen.getByRole('button', { name: 'Remove @new_voter' }))

    expect(confirm).toHaveBeenCalledWith(
      "Remove @new_voter's pending registration? This cannot be undone.",
    )
    expect(removePendingVoterRegistration).toHaveBeenCalledWith('request-1')
    expect(
      await screen.findByText('No voter registrations need approval.'),
    ).toBeInTheDocument()
    confirm.mockRestore()
  })

  it('keeps a pending registration when the administrator cancels removal', async () => {
    const user = userEvent.setup()
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
    render(<PendingMemberApprovals />)

    expect(await screen.findByText('@new_voter')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Remove @new_voter' }))

    expect(removePendingVoterRegistration).not.toHaveBeenCalled()
    expect(screen.getByText('@new_voter')).toBeInTheDocument()
    confirm.mockRestore()
  })
})

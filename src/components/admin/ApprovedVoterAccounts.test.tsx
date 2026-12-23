import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import ApprovedVoterAccounts from './ApprovedVoterAccounts'
import {
  listApprovedVoterAccounts,
  replaceVoterSecurityCode,
} from '../../services/voterRegistrations'

vi.mock('../../services/voterRegistrations', () => ({
  listApprovedVoterAccounts: vi.fn(),
  replaceVoterSecurityCode: vi.fn(),
  subscribeToApprovedVoterAccountChanges: vi.fn(() => vi.fn()),
}))

describe('ApprovedVoterAccounts', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(listApprovedVoterAccounts).mockResolvedValue([
      {
        id: 'member-1',
        x_username: 'approved_voter',
        display_name: '@approved_voter',
        created_at: '2026-12-23T00:00:00.000Z',
      },
    ])
    vi.mocked(replaceVoterSecurityCode).mockResolvedValue(undefined)
  })

  it('shows only a hidden-code status and can securely replace the code', async () => {
    const user = userEvent.setup()
    render(<ApprovedVoterAccounts />)

    expect(await screen.findByText('@approved_voter')).toBeInTheDocument()
    expect(screen.getByText('Set · hidden')).toBeInTheDocument()

    const codeInput = screen.getByLabelText(
      'Replacement security code for @approved_voter',
    )
    expect(codeInput).toHaveAttribute('type', 'password')
    await user.type(codeInput, 'new-private-security-code')
    await user.click(screen.getByRole('button', { name: 'Replace code' }))

    expect(replaceVoterSecurityCode).toHaveBeenCalledWith(
      'member-1',
      'new-private-security-code',
    )
    expect(
      await screen.findByText(
        'The code for @approved_voter was replaced. Send the new code privately.',
      ),
    ).toBeInTheDocument()
    expect(codeInput).toHaveValue('')
  })

  it('requires a sufficiently long replacement code', async () => {
    const user = userEvent.setup()
    render(<ApprovedVoterAccounts />)

    const codeInput = await screen.findByLabelText(
      'Replacement security code for @approved_voter',
    )
    await user.type(codeInput, 'too-short')
    await user.click(screen.getByRole('button', { name: 'Replace code' }))

    expect(replaceVoterSecurityCode).not.toHaveBeenCalled()
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Enter a replacement code with at least 12 characters.',
    )
  })
})

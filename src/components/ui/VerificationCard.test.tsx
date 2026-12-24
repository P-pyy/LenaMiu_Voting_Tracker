import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { AuthContext, type AuthContextValue } from '../../contexts/auth-context'
import { submitVoterRegistration } from '../../services/voterRegistrations'
import VerificationCard from './VerificationCard'

vi.mock('../../services/voterRegistrations', () => ({
  submitVoterRegistration: vi.fn(),
}))

function renderVerificationCard(mode: 'member' | 'admin' = 'member') {
  const auth: AuthContextValue = {
    session: null,
    profile: null,
    loading: false,
    configured: true,
    error: '',
    profileRealtimeError: '',
    signIn: vi.fn().mockResolvedValue(undefined),
    signOut: vi.fn().mockResolvedValue(undefined),
  }

  return render(
    <AuthContext.Provider value={auth}>
      <MemoryRouter>
        <VerificationCard mode={mode} />
      </MemoryRouter>
    </AuthContext.Provider>,
  )
}

describe('VerificationCard voter registration', () => {
  it('lets a voter create an account and explains that approval is required', async () => {
    const user = userEvent.setup()
    vi.mocked(submitVoterRegistration).mockResolvedValue(undefined)
    renderVerificationCard()

    await user.click(screen.getByRole('button', { name: 'Create an account' }))
    expect(
      screen.queryByText('Register as a voter. An admin must approve your account.'),
    ).not.toBeInTheDocument()
    await user.type(screen.getByLabelText('X (Twitter) Username'), 'new_voter')
    expect(
      screen.getByLabelText('How long have you been a Gumberbear?'),
    ).not.toHaveAttribute('placeholder')
    await user.type(
      screen.getByLabelText('How long have you been a Gumberbear?'),
      'Since 2021',
    )
    await user.click(screen.getByRole('button', { name: 'Verify Account' }))

    expect(submitVoterRegistration).toHaveBeenCalledWith('new_voter', 'Since 2021')
    expect(await screen.findByRole('status')).toHaveTextContent(
      'Please wait for an admin to verify your account. If approved, the admin will send you a security code to sign in.',
    )
    expect(screen.queryByLabelText('Security Code')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Confirm Security Code')).not.toBeInTheDocument()
  })

  it('does not offer voter registration on the admin login form', () => {
    renderVerificationCard('admin')

    expect(
      screen.queryByRole('button', { name: 'Create an account' }),
    ).not.toBeInTheDocument()
  })
})

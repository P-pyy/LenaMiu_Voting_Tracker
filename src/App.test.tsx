import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import App from './App'

describe('App authentication', () => {
  it('renders the username and security-code sign-in form', () => {
    window.history.pushState({}, '', '/')
    render(<App />)

    expect(screen.getByRole('heading', { name: 'Login' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'View Results' })).not.toBeInTheDocument()
    expect(
      screen.queryByText('Use the unique security code issued by the admin.'),
    ).not.toBeInTheDocument()
    expect(
      screen.queryByText("Welcome back! Let's get you inside."),
    ).not.toBeInTheDocument()
    expect(screen.getByLabelText('X (Twitter) Username')).toBeInTheDocument()
    expect(screen.getByLabelText('Security Code')).toBeInTheDocument()
    expect(screen.getByLabelText('Security Code')).toHaveAttribute(
      'placeholder',
      'Enter your password',
    )
    expect(screen.getByRole('button', { name: 'Login' })).toBeInTheDocument()
  })

  it('requires a signed-in team account before opening admin sign-in', () => {
    window.history.pushState({}, '', '/admin/login')
    render(<App />)

    expect(screen.getByRole('heading', { name: 'Login' })).toBeInTheDocument()
  })

  it('requires both the username and code', async () => {
    const user = userEvent.setup()
    window.history.pushState({}, '', '/')
    render(<App />)

    await user.click(screen.getByRole('button', { name: 'Login' }))

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Enter your X username and security code.',
    )
  })

  it('does not claim sign-in when Supabase is not configured', async () => {
    const user = userEvent.setup()
    window.history.pushState({}, '', '/')
    render(<App />)

    await user.type(screen.getByLabelText('X (Twitter) Username'), 'member_01')
    await user.type(screen.getByLabelText('Security Code'), 'a-private-code')
    await user.click(screen.getByRole('button', { name: 'Login' }))

    expect(screen.getByRole('alert')).toHaveTextContent('Supabase is not configured.')
    expect(screen.queryByText('Total Email Accounts')).not.toBeInTheDocument()
  })

  it('redirects unauthenticated dashboard requests back to sign-in', () => {
    window.history.pushState({}, '', '/dashboard')
    render(<App />)

    expect(screen.getByRole('heading', { name: 'Login' })).toBeInTheDocument()
    expect(screen.queryByText('Total Email Accounts')).not.toBeInTheDocument()
  })

  it('requires authentication before opening personal voting history', () => {
    window.history.pushState({}, '', '/dashboard/history')
    render(<App />)

    expect(screen.getByRole('heading', { name: 'Login' })).toBeInTheDocument()
    expect(
      screen.queryByRole('dialog', { name: 'Voting History' }),
    ).not.toBeInTheDocument()
  })
})

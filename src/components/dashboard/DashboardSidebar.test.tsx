import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { Session } from '@supabase/supabase-js'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import AdminLoginPage from '../../pages/AdminLoginPage'
import { AuthContext, type AuthContextValue } from '../../contexts/auth-context'
import DashboardSidebar from './DashboardSidebar'

const adminSession: Session = {
  access_token: 'test-access-token',
  refresh_token: 'test-refresh-token',
  expires_in: 3600,
  token_type: 'bearer',
  user: {
    id: 'admin-1',
    app_metadata: { provider: 'email', providers: ['email'] },
    user_metadata: {},
    aud: 'authenticated',
    created_at: '2026-12-23T00:00:00.000Z',
  },
}

describe('DashboardSidebar admin access', () => {
  it('shows admin sign-in from the sidebar and opens the panel after sign-in', async () => {
    const user = userEvent.setup()
    const signIn = vi.fn<AuthContextValue['signIn']>().mockResolvedValue(undefined)
    const auth: AuthContextValue = {
      session: adminSession,
      profile: {
        id: 'admin-1',
        x_username: 'party_admin',
        display_name: 'Admin',
        gumberbear_answer: '',
        role: 'admin',
        is_approved: true,
      },
      loading: false,
      configured: true,
      error: '',
      profileRealtimeError: '',
      signIn,
      signOut: async () => {},
    }

    render(
      <AuthContext.Provider value={auth}>
        <MemoryRouter initialEntries={['/dashboard']}>
          <Routes>
            <Route
              path="/dashboard"
              element={
                <>
                  <DashboardSidebar />
                  <h1>Dashboard</h1>
                </>
              }
            />
            <Route path="/admin/login" element={<AdminLoginPage />} />
            <Route path="/dashboard/admin" element={<h1>Admin Dashboard</h1>} />
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>,
    )

    expect(
      screen.getByText('Admin', { selector: '.dashboard-mobile-member span' }),
    ).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Admin' }))
    expect(
      await screen.findByRole('heading', { name: 'Admin Login' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('navigation', { name: 'Dashboard navigation' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Logout' })).toBeInTheDocument()

    await user.type(screen.getByLabelText('X (Twitter) Username'), 'party_admin')
    await user.type(screen.getByLabelText('Security Code'), 'test-code')
    await user.click(screen.getByRole('button', { name: 'Login' }))

    expect(
      await screen.findByRole('heading', { name: 'Admin Dashboard' }),
    ).toBeInTheDocument()
    expect(signIn).toHaveBeenCalledWith('party_admin', 'test-code')
  })

  it('signs out from the admin panel sidebar', async () => {
    const user = userEvent.setup()
    const auth: AuthContextValue = {
      session: adminSession,
      profile: {
        id: 'admin-1',
        x_username: 'party_admin',
        display_name: 'Admin',
        gumberbear_answer: '',
        role: 'admin',
        is_approved: true,
      },
      loading: false,
      configured: true,
      error: '',
      profileRealtimeError: '',
      signIn: vi.fn<AuthContextValue['signIn']>().mockResolvedValue(undefined),
      signOut: vi.fn<AuthContextValue['signOut']>().mockResolvedValue(undefined),
    }

    render(
      <AuthContext.Provider value={auth}>
        <MemoryRouter initialEntries={['/dashboard/admin']}>
          <Routes>
            <Route
              path="/dashboard/admin"
              element={
                <>
                  <DashboardSidebar />
                  <h1>Admin Dashboard</h1>
                </>
              }
            />
            <Route path="/" element={<h1>Signed out</h1>} />
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>,
    )

    await user.click(screen.getByRole('button', { name: 'Logout' }))

    expect(await screen.findByRole('heading', { name: 'Signed out' })).toBeInTheDocument()
    expect(auth.signOut).toHaveBeenCalledOnce()
  })

  it('shows member navigation without admin-only links or a mobile logo button', () => {
    const auth: AuthContextValue = {
      session: adminSession,
      profile: {
        id: 'member-1',
        x_username: 'party_member',
        display_name: 'Member',
        gumberbear_answer: '',
        role: 'member',
        is_approved: true,
      },
      loading: false,
      configured: true,
      error: '',
      profileRealtimeError: '',
      signIn: async () => {},
      signOut: async () => {},
    }

    render(
      <AuthContext.Provider value={auth}>
        <MemoryRouter initialEntries={['/dashboard']}>
          <DashboardSidebar />
        </MemoryRouter>
      </AuthContext.Provider>,
    )

    expect(screen.queryByRole('button', { name: 'Email Generator' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Go to Dashboard' })).toBeNull()
    expect(
      screen.getByText('Member', { selector: '.dashboard-mobile-member span' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('navigation', { name: 'Mobile primary navigation' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Open Dashboard' })).toHaveAttribute(
      'aria-current',
      'page',
    )
  })

  it.each(['/dashboard/results', '/dashboard/leaderboard'])(
    'uses the shared mobile header without a submit shortcut on %s',
    (route) => {
      const auth: AuthContextValue = {
        session: adminSession,
        profile: {
          id: 'member-1',
          x_username: 'party_member',
          display_name: 'Member',
          gumberbear_answer: '',
          role: 'member',
          is_approved: true,
        },
        loading: false,
        configured: true,
        error: '',
        profileRealtimeError: '',
        signIn: async () => {},
        signOut: async () => {},
      }

      render(
        <AuthContext.Provider value={auth}>
          <MemoryRouter initialEntries={[route]}>
            <DashboardSidebar />
          </MemoryRouter>
        </AuthContext.Provider>,
      )

      const mobileHeader = screen.getByRole('banner')
      expect(mobileHeader).toBeInTheDocument()
      expect(mobileHeader).not.toHaveClass('dashboard-mobile-header--results')
      expect(mobileHeader?.querySelector('.dashboard-mobile-brand')).toBeNull()
      expect(
        within(mobileHeader).queryByRole('button', { name: 'Submit Accounts' }),
      ).not.toBeInTheDocument()
      expect(mobileHeader?.querySelector('img')).toHaveAttribute(
        'src',
        '/images/mascots/lumi-main.png',
      )
    },
  )

  it('does not show Email Generator on the admin login page', () => {
    const auth: AuthContextValue = {
      session: adminSession,
      profile: {
        id: 'admin-1',
        x_username: 'party_admin',
        display_name: 'Admin',
        gumberbear_answer: '',
        role: 'admin',
        is_approved: true,
      },
      loading: false,
      configured: true,
      error: '',
      profileRealtimeError: '',
      signIn: async () => {},
      signOut: async () => {},
    }

    render(
      <AuthContext.Provider value={auth}>
        <MemoryRouter initialEntries={['/admin/login']}>
          <DashboardSidebar />
        </MemoryRouter>
      </AuthContext.Provider>,
    )

    expect(screen.queryByRole('button', { name: 'Email Generator' })).toBeNull()
  })

  it('navigates members to Submit Accounts from the sidebar', async () => {
    const user = userEvent.setup()
    const auth: AuthContextValue = {
      session: adminSession,
      profile: {
        id: 'member-1',
        x_username: 'party_member',
        display_name: 'Member',
        gumberbear_answer: '',
        role: 'member',
        is_approved: true,
      },
      loading: false,
      configured: true,
      error: '',
      profileRealtimeError: '',
      signIn: async () => {},
      signOut: async () => {},
    }

    render(
      <AuthContext.Provider value={auth}>
        <MemoryRouter initialEntries={['/dashboard']}>
          <Routes>
            <Route
              path="/dashboard"
              element={
                <>
                  <DashboardSidebar />
                  <h1>Dashboard</h1>
                </>
              }
            />
            <Route
              path="/dashboard/submit-accounts"
              element={<h1>Submit Accounts Page</h1>}
            />
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>,
    )

    await user.click(
      within(screen.getByRole('navigation', { name: 'Dashboard navigation' })).getByRole(
        'button',
        { name: 'Submit Accounts' },
      ),
    )
    expect(
      await screen.findByRole('heading', { name: 'Submit Accounts Page' }),
    ).toBeInTheDocument()
  })

  it('offers a Submit Accounts shortcut after the member profile in the mobile header', async () => {
    const user = userEvent.setup()
    const auth: AuthContextValue = {
      session: adminSession,
      profile: {
        id: 'member-1',
        x_username: 'party_member',
        display_name: 'Member',
        gumberbear_answer: '',
        role: 'member',
        is_approved: true,
      },
      loading: false,
      configured: true,
      error: '',
      profileRealtimeError: '',
      signIn: async () => {},
      signOut: async () => {},
    }

    render(
      <AuthContext.Provider value={auth}>
        <MemoryRouter initialEntries={['/dashboard']}>
          <Routes>
            <Route
              path="/dashboard"
              element={
                <>
                  <DashboardSidebar />
                  <h1>Dashboard</h1>
                </>
              }
            />
            <Route
              path="/dashboard/submit-accounts"
              element={<h1>Submit Accounts Page</h1>}
            />
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>,
    )

    const mobileHeader = screen.getByRole('banner')
    const submitButton = within(mobileHeader).getByRole('button', {
      name: 'Submit Accounts',
    })
    const memberProfile = mobileHeader.querySelector('.dashboard-mobile-member')
    expect(memberProfile).not.toBeNull()
    expect(memberProfile?.compareDocumentPosition(submitButton)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    )

    await user.click(submitButton)
    expect(
      await screen.findByRole('heading', { name: 'Submit Accounts Page' }),
    ).toBeInTheDocument()
  })

  it('navigates to the admin-only Email Generator from the sidebar', async () => {
    const user = userEvent.setup()
    const auth: AuthContextValue = {
      session: adminSession,
      profile: {
        id: 'admin-1',
        x_username: 'party_admin',
        display_name: 'Admin',
        gumberbear_answer: '',
        role: 'admin',
        is_approved: true,
      },
      loading: false,
      configured: true,
      error: '',
      profileRealtimeError: '',
      signIn: async () => {},
      signOut: async () => {},
    }

    render(
      <AuthContext.Provider value={auth}>
        <MemoryRouter initialEntries={['/dashboard/admin']}>
          <Routes>
            <Route
              path="/dashboard/admin"
              element={
                <>
                  <DashboardSidebar />
                  <h1>Admin Dashboard</h1>
                </>
              }
            />
            <Route
              path="/dashboard/admin/bulk-inbox-generator"
              element={<h1>Email Generator</h1>}
            />
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>,
    )

    await user.click(screen.getByRole('button', { name: 'Email Generator' }))

    expect(
      await screen.findByRole('heading', { name: 'Email Generator' }),
    ).toBeInTheDocument()
  })

  it('uses the original dashboard sidebar on the Email Generator page', () => {
    const auth: AuthContextValue = {
      session: adminSession,
      profile: {
        id: 'admin-1',
        x_username: 'party_admin',
        display_name: 'Admin',
        gumberbear_answer: '',
        role: 'admin',
        is_approved: true,
      },
      loading: false,
      configured: true,
      error: '',
      profileRealtimeError: '',
      signIn: vi.fn<AuthContextValue['signIn']>().mockResolvedValue(undefined),
      signOut: vi.fn<AuthContextValue['signOut']>().mockResolvedValue(undefined),
    }

    render(
      <AuthContext.Provider value={auth}>
        <MemoryRouter initialEntries={['/dashboard/admin/bulk-inbox-generator']}>
          <DashboardSidebar />
        </MemoryRouter>
      </AuthContext.Provider>,
    )

    const navigation = screen.getByRole('navigation', { name: 'Dashboard navigation' })
    expect(
      screen.getByRole('button', { name: 'Translation language' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'LenaMiu Partylist' })).toHaveAttribute(
      'src',
      '/images/mascots/LenaMiu_Partylist_logo.png',
    )
    expect(screen.getByRole('img', { name: 'LUMI mascot' })).toHaveAttribute(
      'src',
      '/images/mascots/lumi-main.png',
    )
    expect(
      within(navigation).queryByRole('button', { name: 'Voting History' }),
    ).not.toBeInTheDocument()
    expect(
      within(navigation).getByRole('button', { name: 'Submit Accounts' }),
    ).toBeInTheDocument()
    expect(document.querySelector('.email-generator-sidebar')).toBeNull()
  })
})

import { render, screen } from '@testing-library/react'
import type { Session } from '@supabase/supabase-js'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { AuthContext, type AuthContextValue } from '../contexts/auth-context'
import { RequireAdmin, RequireAuth } from './ProtectedRoutes'

function renderAdminRoute(role: 'member' | 'admin') {
  const auth: AuthContextValue = {
    session: null,
    profile: {
      id: 'user-1',
      x_username: 'team_member',
      display_name: '@team_member',
      gumberbear_answer: '',
      role,
      is_approved: true,
    },
    loading: false,
    configured: true,
    error: '',
    profileRealtimeError: '',
    signIn: async () => {},
    signOut: async () => {},
  }

  return render(
    <AuthContext.Provider value={auth}>
      <MemoryRouter initialEntries={['/dashboard/admin']}>
        <Routes>
          <Route element={<RequireAdmin />}>
            <Route path="/dashboard/admin" element={<h1>Admin panel</h1>} />
          </Route>
          <Route path="/admin/login" element={<h1>Admin Sign In</h1>} />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  )
}

describe('RequireAuth voter approval', () => {
  it('blocks an unapproved voter from entering the dashboard', () => {
    const session: Session = {
      access_token: 'test-access-token',
      refresh_token: 'test-refresh-token',
      expires_in: 3600,
      token_type: 'bearer',
      user: {
        id: 'voter-1',
        app_metadata: { provider: 'email', providers: ['email'] },
        user_metadata: {},
        aud: 'authenticated',
        created_at: '2026-12-23T00:00:00.000Z',
      },
    }
    const auth: AuthContextValue = {
      session,
      profile: {
        id: 'voter-1',
        x_username: 'new_voter',
        display_name: '@new_voter',
        gumberbear_answer: 'Since 2021',
        role: 'member',
        is_approved: false,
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
            <Route element={<RequireAuth />}>
              <Route path="/dashboard" element={<h1>Voter dashboard</h1>} />
            </Route>
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>,
    )

    expect(
      screen.getByRole('heading', { name: 'Voter account awaiting approval' }),
    ).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Voter dashboard' })).toBeNull()
  })
})

describe('RequireAdmin', () => {
  it('redirects team members to the admin sign-in page', () => {
    renderAdminRoute('member')

    expect(screen.getByRole('heading', { name: 'Admin Sign In' })).toBeInTheDocument()
  })

  it('allows administrator profiles to view the admin panel', () => {
    renderAdminRoute('admin')

    expect(screen.getByRole('heading', { name: 'Admin panel' })).toBeInTheDocument()
  })
})

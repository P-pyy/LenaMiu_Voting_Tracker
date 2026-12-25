import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { Session } from '@supabase/supabase-js'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { AuthContext, type AuthContextValue } from '../contexts/auth-context'
import { RequireAuth } from '../routes/ProtectedRoutes'
import * as leaderboard from '../services/leaderboard'
import * as accountSubmissions from '../services/accountSubmissions'
import * as votingAccounts from '../services/votingAccounts'
import * as voterRegistrations from '../services/voterRegistrations'
import type { LeaderboardSubmission, LeaderboardVote } from '../services/leaderboard'
import type { VotingAccount } from '../types/dashboard'
import AdminLoginPage from './AdminLoginPage'
import AdminPage from './AdminPage'

const realtimeHarness = vi.hoisted(() => ({
  pendingRegistrationsChanged: null as (() => void) | null,
  approvedVotersChanged: null as (() => void) | null,
  votingAccountsChanged: null as (() => void) | null,
  accountSubmissionsChanged: null as (() => void) | null,
}))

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

const zeroTotals = {
  total_accounts: 0,
  tbo_votes_completed: 0,
  tbo_accounts_submitted: 0,
  line_accounts_submitted: 0,
}

function renderAdminPage({
  voteHistory = [],
  submissionHistory = [],
  totals = zeroTotals,
}: {
  voteHistory?: LeaderboardVote[]
  submissionHistory?: LeaderboardSubmission[]
  totals?: typeof zeroTotals
} = {}) {
  realtimeHarness.pendingRegistrationsChanged = null
  realtimeHarness.approvedVotersChanged = null
  realtimeHarness.votingAccountsChanged = null
  realtimeHarness.accountSubmissionsChanged = null
  const signOut = vi.fn<AuthContextValue['signOut']>().mockResolvedValue(undefined)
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
    signOut,
  }
  vi.spyOn(votingAccounts, 'listVotingAccounts').mockResolvedValue([])
  vi.spyOn(votingAccounts, 'getVotingAccountTotals').mockResolvedValue(totals)
  vi.spyOn(votingAccounts, 'subscribeToVotingAccountChanges').mockImplementation(
    (onChange) => {
      realtimeHarness.votingAccountsChanged = onChange
      return vi.fn()
    },
  )
  vi.spyOn(leaderboard, 'listLeaderboardVotes').mockResolvedValue(voteHistory)
  vi.spyOn(leaderboard, 'listLeaderboardSubmissions').mockResolvedValue(submissionHistory)
  vi.spyOn(voterRegistrations, 'listPendingVoterRegistrations').mockResolvedValue([])
  vi.spyOn(voterRegistrations, 'listApprovedVoterAccounts').mockResolvedValue([])
  vi.spyOn(accountSubmissions, 'listPendingAccountSubmissionRequests').mockResolvedValue(
    [],
  )
  vi.spyOn(accountSubmissions, 'subscribeToAccountSubmissionChanges').mockImplementation(
    (onChange) => {
      realtimeHarness.accountSubmissionsChanged = onChange
      return vi.fn()
    },
  )
  vi.spyOn(
    voterRegistrations,
    'subscribeToPendingVoterRegistrationChanges',
  ).mockImplementation((onChange) => {
    realtimeHarness.pendingRegistrationsChanged = onChange
    return vi.fn()
  })
  vi.spyOn(
    voterRegistrations,
    'subscribeToApprovedVoterAccountChanges',
  ).mockImplementation((onChange) => {
    realtimeHarness.approvedVotersChanged = onChange
    return vi.fn()
  })

  render(
    <AuthContext.Provider value={auth}>
      <MemoryRouter initialEntries={['/dashboard/admin']}>
        <Routes>
          <Route element={<RequireAuth />}>
            <Route path="/dashboard/admin" element={<AdminPage />} />
            <Route path="/admin/login" element={<AdminLoginPage />} />
          </Route>
          <Route path="/" element={<h1>Team Sign In</h1>} />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  )

  return signOut
}

describe('AdminPage', () => {
  it('refreshes accounts and activity history when shared data changes in Realtime', async () => {
    renderAdminPage()
    await screen.findByText('No voting accounts match your search.')
    await screen.findByText('No completed votes are recorded yet.')
    await screen.findByText('No account submissions are recorded yet.')

    const account: VotingAccount = {
      id: 'account-1',
      email: 'new-account@example.com',
      platform: 'line',
      review_status: 'active',
      vote_completed: true,
      notes: '',
      created_at: '2026-12-24T00:00:00.000Z',
    }
    vi.mocked(votingAccounts.listVotingAccounts).mockResolvedValue([account])
    vi.mocked(leaderboard.listLeaderboardVotes).mockResolvedValue([
      {
        member_id: 'voter-1',
        member_name: 'team_voter',
        account_id: 'account-1',
        email: null,
        platform: 'line',
        completed_at: '2026-12-24T00:00:00.000Z',
      },
    ])
    vi.mocked(leaderboard.listLeaderboardSubmissions).mockResolvedValue([
      {
        account_id: 'account-1',
        member_id: 'admin-1',
        member_name: 'party_admin',
        platform: 'line',
        submitted_at: '2026-12-24T00:00:00.000Z',
      },
    ])

    await act(async () => {
      realtimeHarness.votingAccountsChanged?.()
    })

    expect(await screen.findByText('new-account@example.com')).toBeInTheDocument()
    const voteTable = await screen.findByRole('table', { name: 'Vote history' })
    const submissionTable = await screen.findByRole('table', {
      name: 'Account submission history',
    })
    expect(within(voteTable).getByText('@team_voter')).toBeInTheDocument()
    expect(within(submissionTable).getByText('@party_admin')).toBeInTheDocument()
  })

  it('refreshes pending registrations when a request changes in Realtime', async () => {
    renderAdminPage()
    await screen.findByText('No voter registrations need approval.')

    vi.mocked(voterRegistrations.listPendingVoterRegistrations).mockResolvedValue([
      {
        id: 'request-1',
        x_username: 'new_voter',
        gumberbear_answer: 'Since 2021',
        created_at: '2026-12-24T00:00:00.000Z',
      },
    ])

    await act(async () => {
      realtimeHarness.pendingRegistrationsChanged?.()
    })

    expect(await screen.findByText('@new_voter')).toBeInTheDocument()
  })

  it('refreshes approved voter accounts when profiles change in Realtime', async () => {
    renderAdminPage()
    await screen.findByText('No approved voter accounts yet.')

    vi.mocked(voterRegistrations.listApprovedVoterAccounts).mockResolvedValue([
      {
        id: 'voter-1',
        x_username: 'approved_voter',
        display_name: '@approved_voter',
        created_at: '2026-12-24T00:00:00.000Z',
      },
    ])

    await act(async () => {
      realtimeHarness.approvedVotersChanged?.()
    })

    expect(await screen.findByText('@approved_voter')).toBeInTheDocument()
  })

  it('returns to admin sign-in without signing out of the app', async () => {
    const user = userEvent.setup()
    const signOut = renderAdminPage()
    await user.click(screen.getByRole('button', { name: 'Logout of admin panel' }))

    expect(
      await screen.findByRole('heading', { name: 'Admin Login' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Logout' })).toBeInTheDocument()
    expect(signOut).not.toHaveBeenCalled()
  })

  it('submits a comma-separated bulk email list', async () => {
    const user = userEvent.setup()
    renderAdminPage()
    vi.spyOn(votingAccounts, 'submitVotingAccounts').mockResolvedValue(undefined)

    await user.click(screen.getByRole('button', { name: 'Bulk Submit' }))
    fireEvent.change(screen.getByRole('textbox', { name: /Email Address List/ }), {
      target: { value: 'first@example.com, second@example.com\nthird@example.com' },
    })
    await user.click(screen.getByRole('button', { name: 'Submit Account' }))

    expect(votingAccounts.submitVotingAccounts).toHaveBeenCalledWith(
      ['first@example.com', 'second@example.com', 'third@example.com'],
      'line',
      '',
    )
    expect(
      await screen.findByText('Added 3 accounts. Approved voters can see them now.'),
    ).toBeInTheDocument()
  })

  it('shows persistent vote and admin submission history with Manila day and time', async () => {
    renderAdminPage({
      totals: {
        total_accounts: 10,
        tbo_votes_completed: 4,
        tbo_accounts_submitted: 7,
        line_accounts_submitted: 3,
      },
      voteHistory: [
        {
          member_id: 'voter-1',
          member_name: 'team_voter',
          account_id: 'deleted-tbo-account',
          email: 'voted-account@gmail.com',
          platform: 'tbo',
          completed_at: '2026-12-23T17:00:00.000Z',
        },
      ],
      submissionHistory: [
        {
          account_id: 'submitted-tbo-account',
          member_id: 'admin-1',
          member_name: 'party_admin',
          platform: 'tbo',
          submitted_at: '2026-12-23T01:30:00.000Z',
        },
      ],
    })

    const voteTable = await screen.findByRole('table', { name: 'Vote history' })
    const submissionTable = await screen.findByRole('table', {
      name: 'Account submission history',
    })

    expect(within(voteTable).getByText('@team_voter')).toBeInTheDocument()
    expect(within(voteTable).getByText('voted-account@gmail.com')).toBeInTheDocument()
    expect(within(voteTable).getByText('TBO')).toBeInTheDocument()
    expect(within(voteTable).getByText(/Thu, Dec 24, 2026, 1:00 AM/)).toBeInTheDocument()
    expect(within(submissionTable).getByText('@party_admin')).toBeInTheDocument()
    expect(
      within(submissionTable).getByText(/Wed, Dec 23, 2026, 9:30 AM/),
    ).toBeInTheDocument()
    expect(
      screen.getByText('TBO Accounts Submitted').nextElementSibling,
    ).toHaveTextContent('7')
    expect(screen.getByText('TBO Votes Completed').nextElementSibling).toHaveTextContent(
      '4',
    )
  })
})

import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import type { Session } from '@supabase/supabase-js'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { AuthContext, type AuthContextValue } from '../contexts/auth-context'
import { RequireAuth } from '../routes/ProtectedRoutes'
import * as leaderboard from '../services/leaderboard'
import * as accountSubmissions from '../services/accountSubmissions'
import * as votingAccounts from '../services/votingAccounts'
import * as voterRegistrations from '../services/voterRegistrations'
import type { LeaderboardVote } from '../services/leaderboard'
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

const zeroSummary = {
  total_accounts: 0,
  tbo_votes_completed: 0,
  tbo_accounts_submitted: 0,
  line_accounts_submitted: 0,
  line_votes_completed: 0,
  remaining_votes: 0,
}

function renderAdminPage({
  voteHistory = [],
  removalHistory = [],
  totals = zeroSummary,
}: {
  voteHistory?: LeaderboardVote[]
  removalHistory?: Awaited<ReturnType<typeof votingAccounts.listRemovedVotingAccounts>>
  totals?: typeof zeroSummary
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
  vi.spyOn(votingAccounts, 'getVotingAccountSummary').mockResolvedValue(totals)
  vi.spyOn(votingAccounts, 'listRemovedVotingAccounts').mockResolvedValue(removalHistory)
  vi.spyOn(votingAccounts, 'subscribeToVotingAccountChanges').mockImplementation(
    (onChange) => {
      realtimeHarness.votingAccountsChanged = onChange
      return vi.fn()
    },
  )
  vi.spyOn(leaderboard, 'listLeaderboardVotes').mockResolvedValue(voteHistory)
  vi.spyOn(voterRegistrations, 'listPendingVoterRegistrations').mockResolvedValue([])
  vi.spyOn(voterRegistrations, 'listApprovedVoterAccounts').mockResolvedValue([])
  vi.spyOn(accountSubmissions, 'listAccountSubmissionBatches').mockResolvedValue([])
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
  it('shows pending account submissions before approved voter accounts', async () => {
    renderAdminPage()

    const pendingSubmissions = await screen.findByRole('heading', {
      name: 'Pending Account Submissions',
    })
    const approvedAccounts = screen.getByRole('heading', {
      name: 'Approved Voter Accounts',
    })

    expect(
      pendingSubmissions.compareDocumentPosition(approvedAccounts) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
  })

  it('keeps the existing Email Generator reachable from the mobile dashboard heading', () => {
    renderAdminPage()

    expect(screen.getByRole('link', { name: 'Open Email Generator' })).toHaveAttribute(
      'href',
      '/dashboard/admin/bulk-inbox-generator',
    )
  })

  it('refreshes database totals and vote history when shared data changes', async () => {
    renderAdminPage()
    await screen.findByText('No completed votes are recorded yet.')
    expect(
      screen.queryByRole('heading', { name: 'Voting Accounts' }),
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole('heading', { name: 'Account Submission History' }),
    ).not.toBeInTheDocument()

    vi.mocked(votingAccounts.getVotingAccountSummary).mockResolvedValue({
      ...zeroSummary,
      line_votes_completed: 1,
      remaining_votes: 1,
    })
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
    await act(async () => {
      realtimeHarness.votingAccountsChanged?.()
    })

    await waitFor(() => {
      expect(screen.getByText('Remaining Votes').nextElementSibling).toHaveTextContent(
        '1',
      )
    })
    expect(screen.getByText('LINE Votes Completed').nextElementSibling).toHaveTextContent(
      '1',
    )
    const voteTable = await screen.findByRole('table', { name: 'Vote history' })
    expect(within(voteTable).getByText(/@team_voter/)).toBeInTheDocument()
    expect(
      screen.queryByRole('heading', { name: 'Account Submission History' }),
    ).not.toBeInTheDocument()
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

  it('omits the admin header while keeping the dashboard logout available', () => {
    renderAdminPage()

    expect(
      screen.queryByRole('heading', { name: 'LenaMiu Partylist' }),
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: 'Logout of admin panel' }),
    ).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Logout' })).toBeInTheDocument()
  })

  it('uses the shared sidebar submission page instead of duplicating its form', () => {
    renderAdminPage()

    expect(
      screen.queryByRole('heading', { name: 'Submit Voting Account' }),
    ).not.toBeInTheDocument()
    expect(
      within(screen.getByRole('navigation', { name: 'Dashboard navigation' })).getByRole(
        'button',
        { name: 'Submit Accounts' },
      ),
    ).toBeInTheDocument()
  })

  it('shows persistent vote history with Manila day and time', async () => {
    renderAdminPage({
      totals: {
        total_accounts: 10,
        tbo_votes_completed: 4,
        tbo_accounts_submitted: 7,
        line_accounts_submitted: 3,
        line_votes_completed: 2,
        remaining_votes: 5,
      },
      voteHistory: [
        {
          member_id: 'voter-1',
          member_name: 'team_voter',
          account_id: 'deleted-tbo-account',
          email: 'voted-account@gmail.com',
          platform: 'tbo',
          completed_at: '2026-12-23T17:00:00.000Z',
          member_role: 'admin',
        },
      ],
    })

    const voteTable = await screen.findByRole('table', { name: 'Vote history' })

    expect(within(voteTable).getByText('@team_voter')).toBeInTheDocument()
    expect(within(voteTable).getByText('voted-account@gmail.com')).toBeInTheDocument()
    expect(within(voteTable).getByText('TBO')).toBeInTheDocument()
    expect(within(voteTable).getByText('Admin')).toBeInTheDocument()
    expect(within(voteTable).getByText(/Thu, Dec 24, 2026, 1:00 AM/)).toBeInTheDocument()
    expect(
      screen.queryByRole('heading', { name: 'Account Submission History' }),
    ).not.toBeInTheDocument()
    expect(
      screen.getByText('TBO Accounts Submitted').nextElementSibling,
    ).toHaveTextContent('7')
    expect(screen.getByText('TBO Votes Completed').nextElementSibling).toHaveTextContent(
      '4',
    )
    expect(screen.getByText('LINE Votes Completed').nextElementSibling).toHaveTextContent(
      '2',
    )
    expect(screen.getByText('Remaining Votes').nextElementSibling).toHaveTextContent('5')
  })

  it('filters vote history by member, Manila date, and platform', async () => {
    renderAdminPage({
      voteHistory: [
        {
          member_id: 'voter-1',
          member_name: 'team_voter',
          account_id: 'tbo-account',
          email: 'tbo@example.com',
          platform: 'tbo',
          completed_at: '2026-12-23T17:00:00.000Z',
        },
        {
          member_id: 'voter-1',
          member_name: 'team_voter',
          account_id: 'line-account',
          email: 'line@example.com',
          platform: 'line',
          completed_at: '2026-12-24T00:00:00.000Z',
        },
        {
          member_id: 'voter-2',
          member_name: 'another_voter',
          account_id: 'other-account',
          email: 'other@example.com',
          platform: 'tbo',
          completed_at: '2026-12-22T16:00:00.000Z',
        },
      ],
    })

    const voteTable = await screen.findByRole('table', { name: 'Vote history' })
    fireEvent.change(
      screen.getByRole('searchbox', { name: 'Search vote history by member' }),
      {
        target: { value: '@TEAM_VOT' },
      },
    )
    fireEvent.change(screen.getByLabelText('Filter votes by date'), {
      target: { value: '2026-12-24' },
    })

    expect(within(voteTable).getByText('tbo@example.com')).toBeInTheDocument()
    expect(within(voteTable).getByText('line@example.com')).toBeInTheDocument()
    expect(within(voteTable).queryByText('other@example.com')).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'TBO' }))

    expect(within(voteTable).getByText('tbo@example.com')).toBeInTheDocument()
    expect(within(voteTable).queryByText('line@example.com')).not.toBeInTheDocument()
  })

  it('shows removed account, remover, reason, and Manila timestamp in admin history', async () => {
    renderAdminPage({
      removalHistory: [
        {
          id: 'removal-1',
          account_id: 'removed-account',
          email: 'removed@example.com',
          platform: 'line',
          removed_by_username: 'party_admin',
          reason: 'verification_code_required',
          removed_at: '2026-12-23T17:00:00.000Z',
        },
      ],
    })

    const table = await screen.findByRole('table', {
      name: 'Removed account history',
    })
    expect(within(table).getByText('@party_admin')).toBeInTheDocument()
    expect(within(table).getByText('removed@example.com')).toBeInTheDocument()
    expect(within(table).getByText('LINE')).toBeInTheDocument()
    expect(within(table).getByText('Need a verification code')).toBeInTheDocument()
    expect(within(table).getByText(/Thu, Dec 24, 2026, 1:00 AM/)).toBeInTheDocument()
  })
})

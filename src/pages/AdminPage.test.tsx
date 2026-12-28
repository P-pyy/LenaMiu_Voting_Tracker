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
import type { AdminHistoryTable } from '../services/votingAccounts'
import type { LeaderboardVote } from '../services/leaderboard'
import type { RemovedVotingAccount } from '../types/dashboard'
import AdminLoginPage from './AdminLoginPage'
import AdminPage from './AdminPage'

const realtimeHarness = vi.hoisted(() => ({
  pendingRegistrationsChanged: null as (() => void) | null,
  approvedVotersChanged: null as (() => void) | null,
  votingAccountsChanged: null as ((tables: readonly AdminHistoryTable[]) => void) | null,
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

function renderAdminPage({
  voteHistory = [],
  removalHistory = [],
}: {
  voteHistory?: LeaderboardVote[]
  removalHistory?: RemovedVotingAccount[]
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
  vi.spyOn(leaderboard, 'listLeaderboardVotes').mockImplementation(
    async ({ page, pageSize, memberSearch = '', platform = 'all' }) => {
      const normalizedSearch = memberSearch.trim().replace(/^@/, '').toLowerCase()
      const filteredVotes = voteHistory.filter(
        (vote) =>
          vote.member_name.toLowerCase().includes(normalizedSearch) &&
          (platform === 'all' || vote.platform === platform),
      )
      const offset = (page - 1) * pageSize
      return {
        votes: filteredVotes.slice(offset, offset + pageSize),
        totalCount: filteredVotes.length,
        recordCount: voteHistory.length,
      }
    },
  )
  vi.spyOn(votingAccounts, 'listRemovedVotingAccountsPage').mockResolvedValue({
    removals: removalHistory,
    totalCount: removalHistory.length,
  })
  vi.spyOn(votingAccounts, 'subscribeToAdminHistoryChanges').mockImplementation(
    (onChange) => {
      realtimeHarness.votingAccountsChanged = onChange
      return vi.fn()
    },
  )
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
  it('omits the voter registration helper paragraph', async () => {
    renderAdminPage()

    const registrations = await screen.findByRole('region', {
      name: 'Voter Registrations',
    })
    expect(
      within(registrations).queryByText(/Review each answer, set a password/),
    ).not.toBeInTheDocument()
  })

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

  it('keeps the Email Generator reachable from the admin sidebar', () => {
    renderAdminPage()

    expect(
      within(screen.getByRole('navigation', { name: 'Dashboard navigation' })).getByRole(
        'button',
        { name: 'Email Generator' },
      ),
    ).toBeInTheDocument()
  })

  it('removes the admin page helper text while keeping its section headings', () => {
    renderAdminPage()

    expect(screen.queryByRole('link', { name: 'Open Email Generator' })).toBeNull()
    expect(screen.queryByText('Voters, accounts & history')).not.toBeInTheDocument()
    expect(
      screen.queryByText(/Accept or reject each member’s complete submission/),
    ).not.toBeInTheDocument()
    expect(
      screen.queryByText(/Login codes are passwords and stay hidden/),
    ).not.toBeInTheDocument()
    expect(
      screen.queryByText(/Removed Gmail addresses, reasons, and who removed them/),
    ).not.toBeInTheDocument()
    expect(
      screen.getByRole('heading', { name: 'Pending Account Submissions' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('heading', { name: 'Approved Voter Accounts' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('heading', { name: 'Removed Account History' }),
    ).toBeInTheDocument()
  })

  it('shows admin scrollbars only while scrolling', async () => {
    renderAdminPage()
    await screen.findByText('No accounts have been removed.')
    vi.useFakeTimers()

    try {
      const adminShell = screen.getByRole('main')
      fireEvent.scroll(window)
      expect(adminShell).toHaveClass('is-scrolling')

      act(() => {
        vi.advanceTimersByTime(700)
      })
      expect(adminShell).not.toHaveClass('is-scrolling')
    } finally {
      vi.useRealTimers()
    }
  })

  it('refreshes removed account history when shared account data changes', async () => {
    renderAdminPage()
    await screen.findByText('No accounts have been removed.')
    vi.mocked(votingAccounts.listRemovedVotingAccountsPage).mockResolvedValue({
      removals: [
        {
          id: 'removed-1',
          account_id: 'account-1',
          email: 'removed@example.com',
          platform: 'line',
          removed_by_username: 'party_admin',
          reason: 'verification_code_required',
          removed_at: '2026-12-24T00:00:00.000Z',
        },
      ],
      totalCount: 1,
    })
    vi.mocked(leaderboard.listLeaderboardVotes).mockResolvedValue({
      votes: [
        {
          member_id: 'voter-1',
          member_name: 'team_voter',
          account_id: 'voted-account',
          email: 'voted@example.com',
          platform: 'tbo',
          completed_at: '2026-12-24T00:00:00.000Z',
        },
      ],
      totalCount: 1,
      recordCount: 1,
    })
    await act(async () => {
      realtimeHarness.votingAccountsChanged?.([
        'voting_account_vote_history',
        'voting_account_removal_history',
      ])
    })

    const removalTable = await screen.findByRole('table', {
      name: 'Removed account history',
    })
    expect(within(removalTable).getByText('removed@example.com')).toBeInTheDocument()

    const voteList = await screen.findByRole('list', { name: 'Recent votes' })
    expect(within(voteList).getByText('voted@example.com')).toBeInTheDocument()
  })

  it('refreshes only the admin dataset affected by a history table change', async () => {
    renderAdminPage()
    await screen.findByText('No accounts have been removed.')
    const initialVoteHistoryCalls = vi.mocked(leaderboard.listLeaderboardVotes).mock.calls
      .length
    const initialRemovalCalls = vi.mocked(votingAccounts.listRemovedVotingAccountsPage)
      .mock.calls.length

    await act(async () => {
      realtimeHarness.votingAccountsChanged?.(['voting_account_vote_history'])
    })

    await waitFor(() =>
      expect(leaderboard.listLeaderboardVotes).toHaveBeenCalledTimes(
        initialVoteHistoryCalls + 1,
      ),
    )
    expect(votingAccounts.listRemovedVotingAccountsPage).toHaveBeenCalledTimes(
      initialRemovalCalls,
    )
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
  })

  it('hides voting history and account submission links from the admin sidebar', () => {
    renderAdminPage()

    const sidebar = screen.getByRole('navigation', { name: 'Dashboard navigation' })
    expect(within(sidebar).queryByRole('button', { name: 'Submit Accounts' })).toBeNull()
    expect(within(sidebar).queryByRole('button', { name: 'Voting History' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Submit Accounts' })).toBeNull()
  })

  it('shows searchable all-member vote history in desktop and mobile layouts', async () => {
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
          member_id: 'voter-2',
          member_name: 'another_voter',
          account_id: 'line-account',
          email: 'line@example.com',
          platform: 'line',
          completed_at: '2026-12-24T00:00:00.000Z',
        },
      ],
    })

    let voteTable = await screen.findByRole('table', { name: 'Vote history' })
    expect(within(voteTable).getByText('@team_voter')).toBeInTheDocument()
    expect(within(voteTable).getByText('tbo@example.com')).toBeInTheDocument()

    let voteList = await screen.findByRole('list', { name: 'Recent votes' })
    expect(within(voteList).getByText('@team_voter')).toBeInTheDocument()
    expect(within(voteList).getByText('tbo@example.com')).toBeInTheDocument()
    expect(within(voteList).getByText('TBO')).toBeInTheDocument()
    fireEvent.change(
      screen.getByRole('textbox', { name: 'Search vote history by member' }),
      { target: { value: 'another' } },
    )
    await waitFor(() => {
      const updatedTable = screen.getByRole('table', { name: 'Vote history' })
      const updatedList = screen.getByRole('list', { name: 'Recent votes' })
      expect(updatedTable).toHaveTextContent('@another_voter')
      expect(updatedTable).not.toHaveTextContent('@team_voter')
      expect(updatedList).toHaveTextContent('line@example.com')
      expect(updatedList).not.toHaveTextContent('tbo@example.com')
    })
    voteTable = screen.getByRole('table', { name: 'Vote history' })
    voteList = screen.getByRole('list', { name: 'Recent votes' })
    expect(within(voteTable).getByText('@another_voter')).toBeInTheDocument()
    expect(within(voteTable).queryByText('@team_voter')).not.toBeInTheDocument()
    expect(within(voteList).getByText('line@example.com')).toBeInTheDocument()
    expect(within(voteList).queryByText('tbo@example.com')).not.toBeInTheDocument()
  })

  it('keeps the full admin vote history available in the scrollable list', async () => {
    const voteHistory = Array.from({ length: 12 }, (_, index) => ({
      member_id: `voter-${index + 1}`,
      member_name: `voter_${index + 1}`,
      account_id: `account-${index + 1}`,
      email: `voter${index + 1}@example.com`,
      platform: index % 2 === 0 ? ('tbo' as const) : ('line' as const),
      completed_at: new Date(Date.UTC(2026, 11, 20, 0, index)).toISOString(),
    }))
    renderAdminPage({ voteHistory })

    const voteTable = await screen.findByRole('table', { name: 'Vote history' })
    expect(within(voteTable).getAllByRole('row')).toHaveLength(13)
    expect(within(voteTable).getByText('@voter_12')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Next page' })).toBeDisabled()
    expect(voteTable.parentElement).toHaveClass('admin-vote-history-table-wrap')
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

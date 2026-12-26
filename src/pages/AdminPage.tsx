import { BarChart3, Check, Globe, Mail, Users } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import DashboardSidebar from '../components/dashboard/DashboardSidebar'
import AccountActivityHistory from '../components/admin/AccountActivityHistory'
import PendingAccountSubmissions from '../components/admin/PendingAccountSubmissions'
import PendingMemberApprovals from '../components/admin/PendingMemberApprovals'
import ApprovedVoterAccounts from '../components/admin/ApprovedVoterAccounts'
import { listLeaderboardSubmissions, listLeaderboardVotes } from '../services/leaderboard'
import type { LeaderboardSubmission, LeaderboardVote } from '../services/leaderboard'
import {
  getVotingAccountSummary,
  listRemovedVotingAccounts,
  scheduleDailyLineVoteRefresh,
  subscribeToVotingAccountChanges,
} from '../services/votingAccounts'
import type { RemovedVotingAccount, VotingAccountSummary } from '../types/dashboard'

export default function AdminPage() {
  const [accountSummary, setAccountSummary] = useState<VotingAccountSummary>({
    total_accounts: 0,
    tbo_votes_completed: 0,
    tbo_accounts_submitted: 0,
    line_accounts_submitted: 0,
    line_votes_completed: 0,
    remaining_votes: 0,
  })
  const [voteHistory, setVoteHistory] = useState<LeaderboardVote[]>([])
  const [submissionHistory, setSubmissionHistory] = useState<LeaderboardSubmission[]>([])
  const [removalHistory, setRemovalHistory] = useState<RemovedVotingAccount[]>([])
  const [historyLoading, setHistoryLoading] = useState(true)
  const [historyError, setHistoryError] = useState('')
  const [accountError, setAccountError] = useState('')
  const [realtimeError, setRealtimeError] = useState('')
  const mountedRef = useRef(false)
  const requestIdRef = useRef(0)
  const historyRequestIdRef = useRef(0)

  const refreshSummary = useCallback(async () => {
    const requestId = ++requestIdRef.current
    try {
      const summary = await getVotingAccountSummary()
      if (mountedRef.current && requestId === requestIdRef.current) {
        setAccountSummary(summary)
        setAccountError('')
      }
    } catch (loadFailure: unknown) {
      if (mountedRef.current && requestId === requestIdRef.current) {
        setAccountError(
          loadFailure instanceof Error
            ? loadFailure.message
            : 'Unable to load voting account totals.',
        )
      }
    }
  }, [])

  const refreshHistory = useCallback(async () => {
    const requestId = ++historyRequestIdRef.current
    try {
      const [votes, submissions, removals] = await Promise.all([
        listLeaderboardVotes(),
        listLeaderboardSubmissions(),
        listRemovedVotingAccounts(),
      ])
      if (mountedRef.current && requestId === historyRequestIdRef.current) {
        setVoteHistory(votes)
        setSubmissionHistory(submissions)
        setRemovalHistory(removals)
        setHistoryError('')
      }
    } catch (loadFailure: unknown) {
      if (mountedRef.current && requestId === historyRequestIdRef.current) {
        setHistoryError(
          loadFailure instanceof Error
            ? loadFailure.message
            : 'Unable to load account activity history.',
        )
      }
    } finally {
      if (mountedRef.current && requestId === historyRequestIdRef.current) {
        setHistoryLoading(false)
      }
    }
  }, [])

  useEffect(() => {
    mountedRef.current = true
    const initialRequestId = ++requestIdRef.current
    void getVotingAccountSummary()
      .then((summary) => {
        if (mountedRef.current && initialRequestId === requestIdRef.current) {
          setAccountSummary(summary)
          setAccountError('')
        }
      })
      .catch((loadFailure: unknown) => {
        if (!mountedRef.current || initialRequestId !== requestIdRef.current) return
        setAccountError(
          loadFailure instanceof Error
            ? loadFailure.message
            : 'Unable to load voting account totals.',
        )
      })

    const initialHistoryRequestId = ++historyRequestIdRef.current
    void Promise.all([
      listLeaderboardVotes(),
      listLeaderboardSubmissions(),
      listRemovedVotingAccounts(),
    ])
      .then(([votes, submissions, removals]) => {
        if (
          !mountedRef.current ||
          initialHistoryRequestId !== historyRequestIdRef.current
        )
          return
        setVoteHistory(votes)
        setSubmissionHistory(submissions)
        setRemovalHistory(removals)
        setHistoryError('')
      })
      .catch((loadFailure: unknown) => {
        if (
          !mountedRef.current ||
          initialHistoryRequestId !== historyRequestIdRef.current
        )
          return
        setHistoryError(
          loadFailure instanceof Error
            ? loadFailure.message
            : 'Unable to load account activity history.',
        )
      })
      .finally(() => {
        if (
          mountedRef.current &&
          initialHistoryRequestId === historyRequestIdRef.current
        ) {
          setHistoryLoading(false)
        }
      })

    const unsubscribe = subscribeToVotingAccountChanges(
      () => {
        void refreshSummary()
        void refreshHistory()
      },
      (status, error) => {
        if (!mountedRef.current) return
        setRealtimeError(
          status === 'disconnected' ? (error?.message ?? 'Connection failed.') : '',
        )
        if (status === 'connected') {
          void refreshSummary()
          void refreshHistory()
        }
      },
    )
    const stopDailyRefresh = scheduleDailyLineVoteRefresh(() => {
      void refreshSummary()
    })

    return () => {
      mountedRef.current = false
      unsubscribe()
      stopDailyRefresh()
    }
  }, [refreshSummary, refreshHistory])

  const completedTbo = accountSummary.tbo_votes_completed
  const completedLine = accountSummary.line_votes_completed
  const totalEmails = accountSummary.total_accounts
  const remainingVotes = accountSummary.remaining_votes

  return (
    <main className="dashboard-shell admin-dashboard-shell">
      <DashboardSidebar />

      <section className="dashboard-main admin-main admin-dashboard-main">
        <header className="dashboard-mobile-page-heading admin-mobile-page-heading">
          <div className="admin-mobile-page-copy">
            <h1>Admin Panel</h1>
            <p>Voters, accounts &amp; history</p>
          </div>
          <Link
            className="admin-mobile-generator-link"
            to="/dashboard/admin/bulk-inbox-generator"
            aria-label="Open Email Generator"
          >
            <Mail size={14} aria-hidden="true" />
            <span>Email Gen</span>
          </Link>
        </header>

        {accountError && (
          <p className="dashboard-data-error" role="alert">
            {accountError}
          </p>
        )}
        {realtimeError && (
          <p className="dashboard-data-error" role="alert">
            Live account updates are unavailable: {realtimeError}
          </p>
        )}
        <section className="summary-grid admin-summary" aria-label="Voting summary">
          <article className="summary-card">
            <span className="summary-icon">
              <Mail size={21} aria-hidden="true" />
            </span>
            <div>
              <span>Total Email Accounts</span>
              <strong>{totalEmails}</strong>
            </div>
          </article>
          <article className="summary-card">
            <span className="summary-icon">
              <Globe size={21} aria-hidden="true" />
            </span>
            <div>
              <span>TBO Accounts Submitted</span>
              <strong>{accountSummary.tbo_accounts_submitted}</strong>
            </div>
          </article>
          <article className="summary-card">
            <span className="summary-icon">
              <Users size={21} aria-hidden="true" />
            </span>
            <div>
              <span>LINE Accounts Submitted</span>
              <strong>{accountSummary.line_accounts_submitted}</strong>
            </div>
          </article>
          <article className="summary-card">
            <span className="summary-icon">
              <Check size={21} aria-hidden="true" />
            </span>
            <div>
              <span>TBO Votes Completed</span>
              <strong>{completedTbo}</strong>
            </div>
          </article>
          <article className="summary-card">
            <span className="summary-icon">
              <Users size={21} aria-hidden="true" />
            </span>
            <div>
              <span>LINE Votes Completed</span>
              <strong>{completedLine}</strong>
            </div>
          </article>
          <article className="summary-card">
            <span className="summary-icon">
              <BarChart3 size={21} aria-hidden="true" />
            </span>
            <div>
              <span>Remaining Votes</span>
              <strong>{remainingVotes}</strong>
            </div>
          </article>
        </section>

        <PendingMemberApprovals />
        <PendingAccountSubmissions />
        <ApprovedVoterAccounts />

        <AccountActivityHistory
          votes={voteHistory}
          submissions={submissionHistory}
          removals={removalHistory}
          loading={historyLoading}
          error={historyError}
        />
      </section>
    </main>
  )
}

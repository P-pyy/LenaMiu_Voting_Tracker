import { BarChart3, Check, Globe, Mail, Users } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import DashboardSidebar from '../components/dashboard/DashboardSidebar'
import AccountActivityHistory from '../components/admin/AccountActivityHistory'
import PendingAccountSubmissions from '../components/admin/PendingAccountSubmissions'
import PendingMemberApprovals from '../components/admin/PendingMemberApprovals'
import ApprovedVoterAccounts from '../components/admin/ApprovedVoterAccounts'
import { listLeaderboardSubmissions, listLeaderboardVotes } from '../services/leaderboard'
import type { LeaderboardSubmission, LeaderboardVote } from '../services/leaderboard'
import {
  getVotingAccountTotals,
  listVotingAccounts,
  scheduleDailyLineVoteRefresh,
  subscribeToVotingAccountChanges,
} from '../services/votingAccounts'
import type { VotingAccount, VotingAccountTotals } from '../types/dashboard'

export default function AdminPage() {
  const [accounts, setAccounts] = useState<VotingAccount[]>([])
  const [accountTotals, setAccountTotals] = useState<VotingAccountTotals>({
    total_accounts: 0,
    tbo_votes_completed: 0,
    tbo_accounts_submitted: 0,
    line_accounts_submitted: 0,
  })
  const [voteHistory, setVoteHistory] = useState<LeaderboardVote[]>([])
  const [submissionHistory, setSubmissionHistory] = useState<LeaderboardSubmission[]>([])
  const [historyLoading, setHistoryLoading] = useState(true)
  const [historyError, setHistoryError] = useState('')
  const [accountError, setAccountError] = useState('')
  const [realtimeError, setRealtimeError] = useState('')
  const mountedRef = useRef(false)
  const requestIdRef = useRef(0)
  const historyRequestIdRef = useRef(0)

  const refreshAccounts = useCallback(async () => {
    const requestId = ++requestIdRef.current
    try {
      const [result, totals] = await Promise.all([
        listVotingAccounts(),
        getVotingAccountTotals(),
      ])
      if (mountedRef.current && requestId === requestIdRef.current) {
        setAccounts(result)
        setAccountTotals(totals)
        setAccountError('')
      }
    } catch (loadFailure: unknown) {
      if (mountedRef.current && requestId === requestIdRef.current) {
        setAccountError(
          loadFailure instanceof Error
            ? loadFailure.message
            : 'Unable to load voting account records.',
        )
      }
    }
  }, [])

  const refreshHistory = useCallback(async () => {
    const requestId = ++historyRequestIdRef.current
    try {
      const [votes, submissions] = await Promise.all([
        listLeaderboardVotes(),
        listLeaderboardSubmissions(),
      ])
      if (mountedRef.current && requestId === historyRequestIdRef.current) {
        setVoteHistory(votes)
        setSubmissionHistory(submissions)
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
    void Promise.all([listVotingAccounts(), getVotingAccountTotals()])
      .then(([result, totals]) => {
        if (mountedRef.current && initialRequestId === requestIdRef.current) {
          setAccounts(result)
          setAccountTotals(totals)
          setAccountError('')
        }
      })
      .catch((loadFailure: unknown) => {
        if (!mountedRef.current || initialRequestId !== requestIdRef.current) return
        setAccountError(
          loadFailure instanceof Error
            ? loadFailure.message
            : 'Unable to load voting account records.',
        )
      })

    const initialHistoryRequestId = ++historyRequestIdRef.current
    void Promise.all([listLeaderboardVotes(), listLeaderboardSubmissions()])
      .then(([votes, submissions]) => {
        if (
          !mountedRef.current ||
          initialHistoryRequestId !== historyRequestIdRef.current
        )
          return
        setVoteHistory(votes)
        setSubmissionHistory(submissions)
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
        void refreshAccounts()
        void refreshHistory()
      },
      (status, error) => {
        if (!mountedRef.current) return
        setRealtimeError(
          status === 'disconnected' ? (error?.message ?? 'Connection failed.') : '',
        )
        if (status === 'connected') {
          void refreshAccounts()
          void refreshHistory()
        }
      },
    )
    const stopDailyRefresh = scheduleDailyLineVoteRefresh(() => {
      void refreshAccounts()
    })

    return () => {
      mountedRef.current = false
      unsubscribe()
      stopDailyRefresh()
    }
  }, [refreshAccounts, refreshHistory])

  const completedTbo = accountTotals.tbo_votes_completed
  const completedLine = accounts.filter(
    (account) =>
      account.platform === 'line' &&
      account.review_status === 'active' &&
      account.vote_completed,
  ).length
  const totalEmails = accountTotals.total_accounts
  const remainingVotes = accounts.filter(
    (account) => account.review_status === 'active' && !account.vote_completed,
  ).length

  return (
    <main className="dashboard-shell admin-dashboard-shell">
      <DashboardSidebar />

      <section className="dashboard-main admin-main admin-dashboard-main">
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
              <strong>{accountTotals.tbo_accounts_submitted}</strong>
            </div>
          </article>
          <article className="summary-card">
            <span className="summary-icon">
              <Users size={21} aria-hidden="true" />
            </span>
            <div>
              <span>LINE Accounts Submitted</span>
              <strong>{accountTotals.line_accounts_submitted}</strong>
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
        <ApprovedVoterAccounts />

        <PendingAccountSubmissions />

        <AccountActivityHistory
          votes={voteHistory}
          submissions={submissionHistory}
          loading={historyLoading}
          error={historyError}
        />
      </section>
    </main>
  )
}

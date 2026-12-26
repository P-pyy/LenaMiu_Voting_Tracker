import { Mail } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import DashboardSidebar from '../components/dashboard/DashboardSidebar'
import AccountActivityHistory from '../components/admin/AccountActivityHistory'
import PendingAccountSubmissions from '../components/admin/PendingAccountSubmissions'
import PendingMemberApprovals from '../components/admin/PendingMemberApprovals'
import ApprovedVoterAccounts from '../components/admin/ApprovedVoterAccounts'
import { listLeaderboardVotes } from '../services/leaderboard'
import type { LeaderboardVote } from '../services/leaderboard'
import {
  listRemovedVotingAccounts,
  subscribeToVotingAccountChanges,
} from '../services/votingAccounts'
import type { RemovedVotingAccount } from '../types/dashboard'

export default function AdminPage() {
  const [voteHistory, setVoteHistory] = useState<LeaderboardVote[]>([])
  const [removalHistory, setRemovalHistory] = useState<RemovedVotingAccount[]>([])
  const [historyLoading, setHistoryLoading] = useState(true)
  const [historyError, setHistoryError] = useState('')
  const [realtimeError, setRealtimeError] = useState('')
  const mountedRef = useRef(false)
  const historyRequestIdRef = useRef(0)

  const refreshHistory = useCallback(async () => {
    const requestId = ++historyRequestIdRef.current
    try {
      const [votes, removals] = await Promise.all([
        listLeaderboardVotes(),
        listRemovedVotingAccounts(),
      ])
      if (mountedRef.current && requestId === historyRequestIdRef.current) {
        setVoteHistory(votes)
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
    const initialHistoryRequestId = ++historyRequestIdRef.current
    void Promise.all([listLeaderboardVotes(), listRemovedVotingAccounts()])
      .then(([votes, removals]) => {
        if (
          !mountedRef.current ||
          initialHistoryRequestId !== historyRequestIdRef.current
        )
          return
        setVoteHistory(votes)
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
      () => void refreshHistory(),
      (status, error) => {
        if (!mountedRef.current) return
        setRealtimeError(
          status === 'disconnected' ? (error?.message ?? 'Connection failed.') : '',
        )
        if (status === 'connected') void refreshHistory()
      },
    )

    return () => {
      mountedRef.current = false
      unsubscribe()
    }
  }, [refreshHistory])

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

        {realtimeError && (
          <p className="dashboard-data-error" role="alert">
            Live history updates are unavailable: {realtimeError}
          </p>
        )}
        <PendingMemberApprovals />
        <PendingAccountSubmissions />
        <ApprovedVoterAccounts />

        <AccountActivityHistory
          votes={voteHistory}
          removals={removalHistory}
          loading={historyLoading}
          error={historyError}
        />
      </section>
    </main>
  )
}

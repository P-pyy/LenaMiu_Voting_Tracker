import { useCallback, useEffect, useRef, useState } from 'react'
import DashboardSidebar from '../components/dashboard/DashboardSidebar'
import AdminVoteHistory from '../components/admin/AdminVoteHistory'
import RemovedAccountHistory from '../components/admin/RemovedAccountHistory'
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
import { useLanguage } from '../contexts/LanguageContext'

export default function AdminPage() {
  const { t } = useLanguage()
  const [voteHistory, setVoteHistory] = useState<LeaderboardVote[]>([])
  const [voteHistoryLoading, setVoteHistoryLoading] = useState(true)
  const [voteHistoryError, setVoteHistoryError] = useState('')
  const [removalHistory, setRemovalHistory] = useState<RemovedVotingAccount[]>([])
  const [removalHistoryLoading, setRemovalHistoryLoading] = useState(true)
  const [removalHistoryError, setRemovalHistoryError] = useState('')
  const [realtimeError, setRealtimeError] = useState('')
  const [isScrolling, setIsScrolling] = useState(false)
  const mountedRef = useRef(false)
  const historyRequestIdRef = useRef(0)
  const voteHistoryRequestIdRef = useRef(0)
  const scrollTimeoutRef = useRef<number | null>(null)

  const refreshVoteHistory = useCallback(async () => {
    const requestId = ++voteHistoryRequestIdRef.current
    try {
      const votes = await listLeaderboardVotes()
      if (mountedRef.current && requestId === voteHistoryRequestIdRef.current) {
        setVoteHistory(votes)
        setVoteHistoryError('')
      }
    } catch (loadFailure: unknown) {
      if (mountedRef.current && requestId === voteHistoryRequestIdRef.current) {
        setVoteHistoryError(
          loadFailure instanceof Error
            ? loadFailure.message
            : 'Unable to load vote history.',
        )
      }
    } finally {
      if (mountedRef.current && requestId === voteHistoryRequestIdRef.current) {
        setVoteHistoryLoading(false)
      }
    }
  }, [t])

  const refreshHistory = useCallback(async () => {
    const requestId = ++historyRequestIdRef.current
    try {
      const removals = await listRemovedVotingAccounts()
      if (mountedRef.current && requestId === historyRequestIdRef.current) {
        setRemovalHistory(removals)
        setRemovalHistoryError('')
      }
    } catch (loadFailure: unknown) {
      if (mountedRef.current && requestId === historyRequestIdRef.current) {
        setRemovalHistoryError(
          loadFailure instanceof Error
            ? loadFailure.message
            : 'Unable to load removed account history.',
        )
      }
    } finally {
      if (mountedRef.current && requestId === historyRequestIdRef.current) {
        setRemovalHistoryLoading(false)
      }
    }
  }, [t])

  useEffect(() => {
    const showScrollbar = () => {
      setIsScrolling(true)
      if (scrollTimeoutRef.current !== null) {
        window.clearTimeout(scrollTimeoutRef.current)
      }
      scrollTimeoutRef.current = window.setTimeout(() => {
        setIsScrolling(false)
        scrollTimeoutRef.current = null
      }, 700)
    }

    window.addEventListener('scroll', showScrollbar, true)
    return () => {
      window.removeEventListener('scroll', showScrollbar, true)
      if (scrollTimeoutRef.current !== null) {
        window.clearTimeout(scrollTimeoutRef.current)
      }
    }
  }, [])

  useEffect(() => {
    mountedRef.current = true
    const initialHistoryRequestId = ++historyRequestIdRef.current
    void refreshVoteHistory()
    void listRemovedVotingAccounts()
      .then((removals) => {
        if (
          !mountedRef.current ||
          initialHistoryRequestId !== historyRequestIdRef.current
        )
          return
        setRemovalHistory(removals)
        setRemovalHistoryError('')
      })
      .catch((loadFailure: unknown) => {
        if (
          !mountedRef.current ||
          initialHistoryRequestId !== historyRequestIdRef.current
        )
          return
        setRemovalHistoryError(
          loadFailure instanceof Error
            ? loadFailure.message
            : 'Unable to load removed account history.',
        )
      })
      .finally(() => {
        if (
          mountedRef.current &&
          initialHistoryRequestId === historyRequestIdRef.current
        ) {
          setRemovalHistoryLoading(false)
        }
      })

    const unsubscribe = subscribeToVotingAccountChanges(
      () => {
        void refreshHistory()
        void refreshVoteHistory()
      },
      (status, error) => {
        if (!mountedRef.current) return
        setRealtimeError(
          status === 'disconnected' ? (error?.message ?? 'Connection failed.') : '',
        )
        if (status === 'connected') {
          void refreshHistory()
          void refreshVoteHistory()
        }
      },
    )

    return () => {
      mountedRef.current = false
      unsubscribe()
    }
  }, [refreshHistory, refreshVoteHistory, t])

  return (
    <main
      className={`dashboard-shell admin-dashboard-shell${isScrolling ? ' is-scrolling' : ''}`}
    >
      <DashboardSidebar />

      <section className="dashboard-main admin-main admin-dashboard-main">
        <h1 className="sr-only">{t('Admin Panel')}</h1>

        {realtimeError && (
          <p className="dashboard-data-error" role="alert">
            {t('Live history updates are unavailable: {error}', {
              error: t(realtimeError),
            })}
          </p>
        )}
        <PendingMemberApprovals />
        <PendingAccountSubmissions />
        <ApprovedVoterAccounts />

        <AdminVoteHistory
          votes={voteHistory}
          loading={voteHistoryLoading}
          error={voteHistoryError}
        />
        <RemovedAccountHistory
          removals={removalHistory}
          loading={removalHistoryLoading}
          error={removalHistoryError}
        />
      </section>
    </main>
  )
}

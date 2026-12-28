import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import DashboardSidebar from '../components/dashboard/DashboardSidebar'
import AdminVoteHistory from '../components/admin/AdminVoteHistory'
import RemovedAccountHistory from '../components/admin/RemovedAccountHistory'
import PendingAccountSubmissions from '../components/admin/PendingAccountSubmissions'
import PendingMemberApprovals from '../components/admin/PendingMemberApprovals'
import ApprovedVoterAccounts from '../components/admin/ApprovedVoterAccounts'
import {
  listRemovedVotingAccountsPage,
  REMOVAL_HISTORY_PAGE_SIZE,
  subscribeToAdminHistoryChanges,
} from '../services/votingAccounts'
import type { RemovedVotingAccount } from '../types/dashboard'
import { useLanguage } from '../contexts/LanguageContext'

export default function AdminPage() {
  const { t } = useLanguage()
  const [voteHistoryRefreshVersion, setVoteHistoryRefreshVersion] = useState(0)
  const [voteHistoryPage, setVoteHistoryPage] = useState(1)
  const [removalHistory, setRemovalHistory] = useState<RemovedVotingAccount[]>([])
  const [removalHistoryCount, setRemovalHistoryCount] = useState(0)
  const [removalHistoryLoading, setRemovalHistoryLoading] = useState(true)
  const [removalHistoryError, setRemovalHistoryError] = useState('')
  const [removalHistoryPage, setRemovalHistoryPage] = useState(1)
  const [realtimeError, setRealtimeError] = useState('')
  const [isScrolling, setIsScrolling] = useState(false)
  const mountedRef = useRef(false)
  const historyRequestIdRef = useRef(0)
  const removalHistoryPageRef = useRef(removalHistoryPage)
  const removalHistoryPageEffectInitializedRef = useRef(false)
  const scrollTimeoutRef = useRef<number | null>(null)

  useLayoutEffect(() => {
    removalHistoryPageRef.current = removalHistoryPage
  }, [removalHistoryPage])

  const refreshHistory = useCallback(async (page = removalHistoryPageRef.current) => {
    const requestId = ++historyRequestIdRef.current
    setRemovalHistoryLoading(true)
    try {
      const result = await listRemovedVotingAccountsPage(page)
      if (mountedRef.current && requestId === historyRequestIdRef.current) {
        setRemovalHistoryCount(result.totalCount)
        const lastPage = Math.max(
          1,
          Math.ceil(result.totalCount / REMOVAL_HISTORY_PAGE_SIZE),
        )
        if (page > lastPage) {
          setRemovalHistoryPage(lastPage)
          return
        }
        setRemovalHistory(result.removals)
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
  }, [])

  const refreshRemovalHistoryAfterChange = useCallback(() => {
    if (removalHistoryPageRef.current !== 1) {
      setRemovalHistoryPage(1)
      return
    }
    void refreshHistory(1)
  }, [refreshHistory])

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
    queueMicrotask(() => {
      if (!mountedRef.current) return
      void refreshHistory(removalHistoryPageRef.current)
    })

    const unsubscribe = subscribeToAdminHistoryChanges(
      (changedTables) => {
        if (changedTables.includes('voting_account_vote_history')) {
          setVoteHistoryPage(1)
          setVoteHistoryRefreshVersion((version) => version + 1)
        }
        if (changedTables.includes('voting_account_removal_history')) {
          refreshRemovalHistoryAfterChange()
        }
      },
      (status, error) => {
        if (!mountedRef.current) return
        setRealtimeError(
          status === 'disconnected' ? (error?.message ?? 'Connection failed.') : '',
        )
        if (status === 'reconnected') {
          setVoteHistoryPage(1)
          refreshRemovalHistoryAfterChange()
          setVoteHistoryRefreshVersion((version) => version + 1)
        }
      },
    )

    return () => {
      mountedRef.current = false
      historyRequestIdRef.current += 1
      unsubscribe()
    }
  }, [refreshHistory, refreshRemovalHistoryAfterChange])

  useEffect(() => {
    if (!removalHistoryPageEffectInitializedRef.current) {
      removalHistoryPageEffectInitializedRef.current = true
      return
    }
    void refreshHistory(removalHistoryPage)
  }, [refreshHistory, removalHistoryPage])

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
          refreshVersion={voteHistoryRefreshVersion}
          page={voteHistoryPage}
          onPageChange={setVoteHistoryPage}
        />
        <RemovedAccountHistory
          removals={removalHistory}
          totalCount={removalHistoryCount}
          page={removalHistoryPage}
          pageSize={REMOVAL_HISTORY_PAGE_SIZE}
          onPageChange={setRemovalHistoryPage}
          loading={removalHistoryLoading}
          error={removalHistoryError}
        />
      </section>
    </main>
  )
}

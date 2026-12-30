import { ChevronLeft, ChevronRight, History, Search } from 'lucide-react'
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import AccountVoteList from '../components/dashboard/AccountVoteList'
import DashboardSidebar from '../components/dashboard/DashboardSidebar'
import VotingHistorySheet from '../components/dashboard/VotingHistorySheet'
import { useAuth } from '../contexts/useAuth'
import { subscribeToDashboardPresence } from '../services/dashboardPresence'
import { getAllTimeLeaderboardVoteTotals } from '../services/leaderboard'
import {
  getDailyVotingAccountActivity,
  getNextVotingAccountAvailabilityAt,
  listVotingAccountsPage,
  markVoteCompleted,
  refreshDailyLineVotes,
  removeVotingAccount,
  scheduleDailyLineVoteRefresh,
  scheduleDailyVotingActivityRefresh,
  subscribeToDashboardVotingAccountChanges,
} from '../services/votingAccounts'
import type { DailyVotingAccountActivity } from '../services/votingAccounts'
import type { AccountRemovalReason, VotingAccountListItem } from '../types/dashboard'
import type { ApprovedVoterAccount } from '../types/dashboard'
import {
  listApprovedVoterAccounts,
  subscribeToApprovedVoterAccountChanges,
} from '../services/voterRegistrations'
import { copyTextToClipboard } from '../utils/clipboard'
import { useLanguage } from '../contexts/LanguageContext'
import LanguageSelector from '../components/shared/LanguageSelector'

const emptyDailyActivity: DailyVotingAccountActivity = {
  tboAddedToday: 0,
  tboUsedToday: 0,
  lineAddedToday: 0,
  lineUsedToday: 0,
}

type MobileDashboardTab = 'tbo' | 'line' | 'active'

interface ActiveMembersPanelContentProps {
  activeMembers: ApprovedVoterAccount[]
  onlineMemberIds: Set<string>
  activeMemberCount: number
  heading: string
}

function ActiveMembersPanelContent({
  activeMembers,
  onlineMemberIds,
  activeMemberCount,
  heading,
}: ActiveMembersPanelContentProps) {
  const { t } = useLanguage()
  const orderedMembers = [...activeMembers].sort((left, right) => {
    const leftOnline = onlineMemberIds.has(left.id)
    const rightOnline = onlineMemberIds.has(right.id)
    if (leftOnline !== rightOnline) return leftOnline ? -1 : 1
    return left.x_username.localeCompare(right.x_username)
  })

  return (
    <>
      <div className="active-members-heading">
        <h2>{heading}</h2>
        <span>
          {activeMemberCount} {t('Online')}
        </span>
      </div>
      <div className="active-members-list">
        {orderedMembers.map((member) => {
          const online = onlineMemberIds.has(member.id)
          return (
            <div
              className={`active-member-row${online ? ' is-online' : ''}`}
              key={member.id}
            >
              <span
                className={online ? 'active-member-dot is-online' : 'active-member-dot'}
                aria-label={t(online ? 'Online' : 'Offline')}
              />
              <span className="active-member-name">@{member.x_username}</span>
              {!online && <span className="active-member-offline">{t('Offline')}</span>}
            </div>
          )
        })}
        {activeMembers.length === 0 && (
          <p className="active-members-empty">{t('No members')}</p>
        )}
      </div>
    </>
  )
}

function getFailureMessage(error: unknown, fallback: string): string {
  if (error instanceof Error) return error.message
  if (
    typeof error === 'object' &&
    error !== null &&
    'message' in error &&
    typeof error.message === 'string'
  ) {
    return error.message
  }
  return fallback
}

function getDailyActivityFailureMessage(error: unknown): string {
  const message = getFailureMessage(error, "Unable to load today's activity.")
  if (
    message.toLowerCase().includes('get_daily_voting_account_activity') &&
    message.toLowerCase().includes('schema cache')
  ) {
    return `Apply the Supabase migration 202612260005_shared_daily_voting_activity.sql, then reload. (${message})`
  }
  return message
}

export default function DashboardPage() {
  const { t } = useLanguage()
  const location = useLocation()
  const navigate = useNavigate()
  const isHistoryOpen = location.pathname === '/dashboard/history'
  const { profile } = useAuth()
  const [mobileDashboardTab, setMobileDashboardTab] = useState<MobileDashboardTab>('tbo')
  const [mobileSearchTerm, setMobileSearchTerm] = useState('')
  const [tboEmailSearch, setTboEmailSearch] = useState('')
  const [lineEmailSearch, setLineEmailSearch] = useState('')
  const [settledTboSearchTerm, setSettledTboSearchTerm] = useState('')
  const [settledLineSearchTerm, setSettledLineSearchTerm] = useState('')
  const [isMobileViewport, setIsMobileViewport] = useState(
    () => typeof window !== 'undefined' && window.innerWidth <= 640,
  )
  const [rowsPerPage, setRowsPerPage] = useState(13)
  const [page, setPage] = useState(1)
  const [accounts, setAccounts] = useState<VotingAccountListItem[]>([])
  const [accountCounts, setAccountCounts] = useState({ tbo: 0, line: 0 })
  const [filteredAccountCounts, setFilteredAccountCounts] = useState({
    tbo: 0,
    line: 0,
  })
  const [availableAccountCounts, setAvailableAccountCounts] = useState({
    tbo: 0,
    line: 0,
  })
  const [nextAccountAvailabilityAt, setNextAccountAvailabilityAt] = useState<
    string | null
  >(null)
  const [availabilityError, setAvailabilityError] = useState('')
  const [loadedAccountQueryKey, setLoadedAccountQueryKey] = useState('')
  const [hasLoadedDailyActivity, setHasLoadedDailyActivity] = useState(false)
  const [hasLoadedVoteTotals, setHasLoadedVoteTotals] = useState(false)
  const [dailyActivityLoading, setDailyActivityLoading] = useState(true)
  const [voteTotalsLoading, setVoteTotalsLoading] = useState(true)
  const [dailyActivity, setDailyActivity] =
    useState<DailyVotingAccountActivity>(emptyDailyActivity)
  const [leaderboardVoteTotals, setLeaderboardVoteTotals] = useState({
    tbo: 0,
    line: 0,
  })
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [activityLoadError, setActivityLoadError] = useState('')
  const [voteTotalsLoadError, setVoteTotalsLoadError] = useState('')
  const [actionError, setActionError] = useState('')
  const [realtimeError, setRealtimeError] = useState('')
  const [presenceError, setPresenceError] = useState('')
  const [activeMembers, setActiveMembers] = useState<ApprovedVoterAccount[]>([])
  const [onlineMemberIds, setOnlineMemberIds] = useState<Set<string>>(new Set())
  const mountedRef = useRef(false)
  const requestIdRef = useRef(0)
  const activityRequestIdRef = useRef(0)
  const voteTotalsRequestIdRef = useRef(0)
  const pageSize = isMobileViewport ? 20 : rowsPerPage
  const tboSearchTerm = isMobileViewport ? mobileSearchTerm : tboEmailSearch
  const lineSearchTerm = isMobileViewport ? mobileSearchTerm : lineEmailSearch
  const accountQueryKey = JSON.stringify({
    page,
    pageSize,
    isMobileViewport,
    tboSearchTerm: settledTboSearchTerm,
    lineSearchTerm: settledLineSearchTerm,
  })
  const accountQueryRef = useRef({
    key: accountQueryKey,
    page,
    pageSize,
    isMobileViewport,
    mobileDashboardTab,
    tboSearchTerm: settledTboSearchTerm,
    lineSearchTerm: settledLineSearchTerm,
  })
  useLayoutEffect(() => {
    accountQueryRef.current = {
      key: accountQueryKey,
      page,
      pageSize,
      isMobileViewport,
      mobileDashboardTab,
      tboSearchTerm: settledTboSearchTerm,
      lineSearchTerm: settledLineSearchTerm,
    }
  }, [
    accountQueryKey,
    isMobileViewport,
    mobileDashboardTab,
    page,
    pageSize,
    settledLineSearchTerm,
    settledTboSearchTerm,
  ])
  const accountQueryEffectInitializedRef = useRef(false)

  useEffect(() => {
    const handleViewportChange = () => {
      const isMobile = window.innerWidth <= 640
      setIsMobileViewport(isMobile)
      setPage(1)
      if (!isMobile) setMobileSearchTerm('')
    }

    window.addEventListener('resize', handleViewportChange)
    return () => window.removeEventListener('resize', handleViewportChange)
  }, [])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const searchChanged =
        tboSearchTerm !== settledTboSearchTerm || lineSearchTerm !== settledLineSearchTerm
      setSettledTboSearchTerm(tboSearchTerm)
      setSettledLineSearchTerm(lineSearchTerm)
      if (searchChanged) setPage(1)
    }, 250)
    return () => window.clearTimeout(timer)
  }, [lineSearchTerm, settledLineSearchTerm, settledTboSearchTerm, tboSearchTerm])

  const refreshAccounts = useCallback(
    async (requestedPage?: number, showSkeleton = true, refreshAvailability = true) => {
      const query = accountQueryRef.current
      const pageToLoad = requestedPage ?? query.page
      const requestId = ++requestIdRef.current
      setLoadError('')
      if (showSkeleton) setLoading(true)
      const availabilityRequest = refreshAvailability
        ? Promise.allSettled([getNextVotingAccountAvailabilityAt()]).then(
            ([result]) => result,
          )
        : Promise.resolve(undefined)
      const [[tboAccountsResult, lineAccountsResult], nextAvailabilityResult] =
        await Promise.all([
          Promise.allSettled([
            listVotingAccountsPage({
              platform: 'tbo',
              page: pageToLoad,
              pageSize: query.pageSize,
              searchTerm: query.tboSearchTerm,
            }),
            listVotingAccountsPage({
              platform: 'line',
              page: pageToLoad,
              pageSize: query.pageSize,
              searchTerm: query.lineSearchTerm,
            }),
          ]),
          availabilityRequest,
        ])

      if (
        !mountedRef.current ||
        requestId !== requestIdRef.current ||
        query.key !== accountQueryRef.current.key
      ) {
        return
      }

      if (nextAvailabilityResult) {
        if (nextAvailabilityResult.status === 'fulfilled') {
          setNextAccountAvailabilityAt(nextAvailabilityResult.value)
          setAvailabilityError('')
        } else {
          setNextAccountAvailabilityAt(null)
          setAvailabilityError(
            getFailureMessage(
              nextAvailabilityResult.reason,
              'Unable to schedule the next account availability refresh.',
            ),
          )
        }
      }

      if (
        tboAccountsResult.status === 'fulfilled' &&
        lineAccountsResult.status === 'fulfilled'
      ) {
        const tboPage = tboAccountsResult.value
        const linePage = lineAccountsResult.value
        setAccountCounts({ tbo: tboPage.accountCount, line: linePage.accountCount })
        setFilteredAccountCounts({
          tbo: tboPage.totalCount,
          line: linePage.totalCount,
        })
        setAvailableAccountCounts({
          tbo: tboPage.availableCount,
          line: linePage.availableCount,
        })
        const paginationCount = query.isMobileViewport
          ? query.mobileDashboardTab === 'line'
            ? linePage.totalCount
            : query.mobileDashboardTab === 'active'
              ? 0
              : tboPage.totalCount
          : Math.max(tboPage.totalCount, linePage.totalCount)
        const finalPage = Math.max(1, Math.ceil(paginationCount / query.pageSize))
        if (pageToLoad > finalPage) {
          setPage(finalPage)
        } else {
          setAccounts([...tboPage.accounts, ...linePage.accounts])
          setLoadedAccountQueryKey(query.key)
        }
        setLoadError('')
      } else {
        const failure =
          tboAccountsResult.status === 'rejected'
            ? tboAccountsResult.reason
            : lineAccountsResult.status === 'rejected'
              ? lineAccountsResult.reason
              : new Error('Unable to load voting accounts.')
        setLoadError(getFailureMessage(failure, 'Unable to load voting accounts.'))
      }

      setLoading(false)
    },
    [],
  )

  useEffect(() => {
    if (!nextAccountAvailabilityAt) return

    const availableAt = Date.parse(nextAccountAvailabilityAt)
    if (!Number.isFinite(availableAt)) return

    const timer = window.setTimeout(
      () => {
        setNextAccountAvailabilityAt(null)
        void refreshAccounts(undefined, false)
      },
      Math.max(1_000, availableAt - Date.now() + 100),
    )

    return () => window.clearTimeout(timer)
  }, [nextAccountAvailabilityAt, refreshAccounts])

  const refreshDailyActivity = useCallback(async (showSkeleton = false) => {
    const requestId = ++activityRequestIdRef.current
    if (showSkeleton) setDailyActivityLoading(true)
    try {
      const activity = await getDailyVotingAccountActivity()
      if (!mountedRef.current || requestId !== activityRequestIdRef.current) return
      setDailyActivity(activity)
      setHasLoadedDailyActivity(true)
      setActivityLoadError('')
      setDailyActivityLoading(false)
    } catch (activityError: unknown) {
      if (!mountedRef.current || requestId !== activityRequestIdRef.current) return
      setActivityLoadError(getDailyActivityFailureMessage(activityError))
      setDailyActivityLoading(false)
    }
  }, [])

  const refreshVoteTotals = useCallback(async (showSkeleton = false) => {
    const requestId = ++voteTotalsRequestIdRef.current
    if (showSkeleton) setVoteTotalsLoading(true)
    try {
      const totals = await getAllTimeLeaderboardVoteTotals()
      if (!mountedRef.current || requestId !== voteTotalsRequestIdRef.current) return
      setLeaderboardVoteTotals(totals)
      setHasLoadedVoteTotals(true)
      setVoteTotalsLoadError('')
      setVoteTotalsLoading(false)
    } catch (totalsError: unknown) {
      if (!mountedRef.current || requestId !== voteTotalsRequestIdRef.current) return
      setVoteTotalsLoadError(
        getFailureMessage(totalsError, 'Unable to load vote totals.'),
      )
      setVoteTotalsLoading(false)
    }
  }, [])

  const refreshDashboardSummary = useCallback(
    async (showSkeleton = false) => {
      await Promise.all([
        refreshDailyActivity(showSkeleton),
        refreshVoteTotals(showSkeleton),
      ])
    },
    [refreshDailyActivity, refreshVoteTotals],
  )

  const refreshAfterAccountChange = useCallback(
    async (showSkeleton = false) => {
      await refreshAccounts(accountQueryRef.current.page, showSkeleton)
    },
    [refreshAccounts],
  )

  const refreshDashboardAfterDailyReset = useCallback(
    async (showSkeleton = false) => {
      try {
        await refreshDailyLineVotes()
        if (mountedRef.current) setActionError('')
      } catch (refreshFailure: unknown) {
        if (mountedRef.current) {
          setActionError(
            getFailureMessage(
              refreshFailure,
              'Unable to refresh daily LINE voting accounts.',
            ),
          )
        }
      }
      if (mountedRef.current) {
        await Promise.all([
          refreshAfterAccountChange(showSkeleton),
          refreshDashboardSummary(showSkeleton),
        ])
      }
    },
    [refreshAfterAccountChange, refreshDashboardSummary],
  )

  useEffect(() => {
    mountedRef.current = true
    queueMicrotask(() => {
      if (mountedRef.current) void refreshDashboardAfterDailyReset(true)
    })

    const unsubscribe = subscribeToDashboardVotingAccountChanges(
      () => {
        void refreshAfterAccountChange()
        void refreshDashboardSummary()
      },
      (status, error) => {
        if (!mountedRef.current) return
        setRealtimeError(
          status === 'disconnected' ? (error?.message ?? 'Connection failed.') : '',
        )
        if (status === 'reconnected') {
          void refreshAfterAccountChange()
          void refreshDashboardSummary()
        }
      },
    )
    const stopDailyRefresh = scheduleDailyLineVoteRefresh(refreshDashboardAfterDailyReset)
    const stopActivityRefresh = scheduleDailyVotingActivityRefresh(() => {
      void refreshDailyActivity()
    })

    return () => {
      mountedRef.current = false
      requestIdRef.current += 1
      activityRequestIdRef.current += 1
      voteTotalsRequestIdRef.current += 1
      unsubscribe()
      stopDailyRefresh()
      stopActivityRefresh()
    }
  }, [
    refreshAfterAccountChange,
    refreshDailyActivity,
    refreshDashboardAfterDailyReset,
    refreshDashboardSummary,
  ])

  useEffect(() => {
    if (!accountQueryEffectInitializedRef.current) {
      accountQueryEffectInitializedRef.current = true
      return
    }
    void refreshAccounts(undefined, true, false)
  }, [
    isMobileViewport,
    settledLineSearchTerm,
    page,
    pageSize,
    refreshAccounts,
    settledTboSearchTerm,
  ])

  useEffect(() => {
    let active = true
    let requestId = 0
    const refreshMembers = async () => {
      const currentRequestId = ++requestId
      try {
        const members = await listApprovedVoterAccounts()
        if (active && currentRequestId === requestId) setActiveMembers(members)
      } catch {
        if (active && currentRequestId === requestId) setActiveMembers([])
      }
    }

    void refreshMembers()
    const unsubscribeProfiles = subscribeToApprovedVoterAccountChanges(
      () => void refreshMembers(),
      (status) => {
        if (status === 'reconnected') void refreshMembers()
      },
    )

    return () => {
      active = false
      requestId += 1
      unsubscribeProfiles()
    }
  }, [])

  const profileId = profile?.id
  const profileUsername = profile?.x_username
  useEffect(() => {
    if (!profileId || !profileUsername) return

    return subscribeToDashboardPresence(
      { id: profileId, x_username: profileUsername },
      setOnlineMemberIds,
      (error) => setPresenceError(error?.message ?? ''),
    )
  }, [profileId, profileUsername])

  const tboAccounts = accounts.filter((account) => account.platform === 'tbo')
  const lineAccounts = accounts.filter((account) => account.platform === 'line')
  const availableTboAccountCount = availableAccountCounts.tbo
  const availableLineAccountCount = availableAccountCounts.line
  const mobilePageRows =
    mobileDashboardTab === 'line' ? filteredAccountCounts.line : filteredAccountCounts.tbo
  const paginationCount = isMobileViewport
    ? mobileDashboardTab === 'active'
      ? 0
      : mobilePageRows
    : Math.max(filteredAccountCounts.tbo, filteredAccountCounts.line)
  const totalPages = Math.max(1, Math.ceil(paginationCount / pageSize))
  const safePage = Math.min(page, totalPages)
  const pageStart = (safePage - 1) * pageSize
  const maxVisiblePages = isMobileViewport ? 3 : 5
  const firstVisiblePage = isMobileViewport
    ? Math.max(1, Math.min(safePage - 1, totalPages - maxVisiblePages + 1))
    : 1
  const visiblePages = Array.from(
    { length: Math.min(totalPages, maxVisiblePages) },
    (_, index) => firstVisiblePage + index,
  )
  const tboVisible = tboAccounts
  const lineVisible = lineAccounts
  const rangeStart = paginationCount === 0 ? 0 : pageStart + 1
  const rangeEnd = Math.min(pageStart + pageSize, paginationCount)
  const activeMemberCount = activeMembers.filter((member) =>
    onlineMemberIds.has(member.id),
  ).length

  const markVoted = async (id: string) => {
    const account = accounts.find((entry) => entry.id === id)
    if (!account || account.vote_completed) return

    setActionError('')
    if (account.platform === 'tbo') {
      setAccounts((current) => current.filter((entry) => entry.id !== id))
      setLeaderboardVoteTotals((current) => ({ ...current, tbo: current.tbo + 1 }))
    } else {
      setAccounts((current) =>
        current.map((entry) =>
          entry.id === id ? { ...entry, vote_completed: true } : entry,
        ),
      )
      setLeaderboardVoteTotals((current) => ({ ...current, line: current.line + 1 }))
    }

    try {
      await markVoteCompleted(id)
      await refreshAfterAccountChange()
      await refreshDashboardSummary()
    } catch (voteFailure: unknown) {
      await refreshAfterAccountChange()
      await refreshDashboardSummary()
      setActionError(
        voteFailure instanceof Error
          ? voteFailure.message
          : 'Unable to update vote status.',
      )
    }
  }

  const removeAccount = async (
    id: string,
    reason: AccountRemovalReason,
  ): Promise<boolean> => {
    const account = accounts.find((entry) => entry.id === id)
    if (!account || account.vote_completed) return false

    setActionError('')
    try {
      await removeVotingAccount(id, reason)
      setAccounts((current) => current.filter((entry) => entry.id !== id))
      await refreshAfterAccountChange()
      return true
    } catch (removeFailure: unknown) {
      await refreshAfterAccountChange()
      setActionError(
        removeFailure instanceof Error
          ? removeFailure.message
          : 'Unable to remove the voting account.',
      )
      return false
    }
  }

  const copyEmail = async (email: string): Promise<boolean> => {
    setActionError('')
    try {
      await copyTextToClipboard(email)
      return true
    } catch (copyFailure: unknown) {
      setActionError(
        copyFailure instanceof Error
          ? copyFailure.message
          : 'Unable to copy the email address.',
      )
      return false
    }
  }

  return (
    <main className="dashboard-shell dashboard-page">
      <DashboardSidebar />

      <section className="dashboard-main">
        <header className="dashboard-mobile-page-heading">
          <h1 className="sr-only">{t('Dashboard')}</h1>
          <LanguageSelector />
          <div className="dashboard-page-heading-actions">
            <button
              className="dashboard-history-link"
              onClick={() => navigate('/dashboard/history')}
              type="button"
            >
              <History size={14} aria-hidden="true" />
              {t('History')}
            </button>
          </div>
        </header>

        <div className="dashboard-workspace" data-mobile-tab={mobileDashboardTab}>
          <div className="dashboard-left-column">
            <section
              className="platform-summary-grid"
              aria-label={t('Platform account availability and activity')}
            >
              {(activityLoadError || voteTotalsLoadError) && (
                <p className="dashboard-data-status" role="alert">
                  {t('Some dashboard totals could not be loaded.')}
                  <button onClick={() => void refreshDashboardSummary()} type="button">
                    {t('Try again')}
                  </button>
                </p>
              )}
              <article
                className="platform-summary platform-summary--tbo"
                aria-labelledby="tbo-summary-title"
              >
                <header className="platform-summary-heading">
                  <span className="platform-summary-icon">
                    <img src="/images/mascots/tbo_logo.jpg" alt="" />
                  </span>
                  <h2 id="tbo-summary-title">{t('Thailand Box Office (Website)')}</h2>
                </header>
                <dl className="platform-summary-stats">
                  <div>
                    <dt>{t('Available Accounts')}</dt>
                    <dd>{availableTboAccountCount}</dd>
                  </div>
                  <div>
                    <dt>{t('Used Today')}</dt>
                    <dd>
                      {dailyActivityLoading ? (
                        <span className="dashboard-summary-skeleton" aria-hidden="true" />
                      ) : activityLoadError && !hasLoadedDailyActivity ? (
                        t('Unavailable')
                      ) : (
                        dailyActivity.tboUsedToday
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt>{t('Total Votes')}</dt>
                    <dd>
                      {voteTotalsLoading ? (
                        <span className="dashboard-summary-skeleton" aria-hidden="true" />
                      ) : voteTotalsLoadError && !hasLoadedVoteTotals ? (
                        t('Unavailable')
                      ) : (
                        leaderboardVoteTotals.tbo
                      )}
                    </dd>
                  </div>
                </dl>
              </article>

              <article
                className="platform-summary platform-summary--line"
                aria-labelledby="line-summary-title"
              >
                <header className="platform-summary-heading">
                  <span className="platform-summary-icon">
                    <img src="/images/mascots/line_logo.jpg" alt="" />
                  </span>
                  <h2 id="line-summary-title">{t('LINE (Daily Voting)')}</h2>
                </header>
                <dl className="platform-summary-stats">
                  <div>
                    <dt>{t('Available Accounts')}</dt>
                    <dd>{availableLineAccountCount}</dd>
                  </div>
                  <div>
                    <dt>{t('Used Today')}</dt>
                    <dd>
                      {dailyActivityLoading ? (
                        <span className="dashboard-summary-skeleton" aria-hidden="true" />
                      ) : activityLoadError && !hasLoadedDailyActivity ? (
                        t('Unavailable')
                      ) : (
                        dailyActivity.lineUsedToday
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt>{t('Total Votes')}</dt>
                    <dd>
                      {voteTotalsLoading ? (
                        <span className="dashboard-summary-skeleton" aria-hidden="true" />
                      ) : voteTotalsLoadError && !hasLoadedVoteTotals ? (
                        t('Unavailable')
                      ) : (
                        leaderboardVoteTotals.line
                      )}
                    </dd>
                  </div>
                </dl>
              </article>
            </section>

            <section className="account-panel">
              <nav
                className="dashboard-mobile-tabs"
                aria-label={t('Voting account lists')}
              >
                <button
                  type="button"
                  aria-pressed={mobileDashboardTab === 'tbo'}
                  onClick={() => {
                    setMobileDashboardTab('tbo')
                    setMobileSearchTerm('')
                    setSettledTboSearchTerm('')
                    setSettledLineSearchTerm('')
                    setPage(1)
                  }}
                >
                  TBO ({accountCounts.tbo})
                </button>
                <button
                  type="button"
                  aria-pressed={mobileDashboardTab === 'line'}
                  onClick={() => {
                    setMobileDashboardTab('line')
                    setMobileSearchTerm('')
                    setSettledTboSearchTerm('')
                    setSettledLineSearchTerm('')
                    setPage(1)
                  }}
                >
                  LINE ({accountCounts.line})
                </button>
                <button
                  type="button"
                  aria-pressed={mobileDashboardTab === 'active'}
                  onClick={() => {
                    setMobileDashboardTab('active')
                    setMobileSearchTerm('')
                    setSettledTboSearchTerm('')
                    setSettledLineSearchTerm('')
                    setPage(1)
                  }}
                >
                  <i className="dashboard-online-dot" aria-hidden="true" />
                  <span>{t('Active ({count})', { count: activeMemberCount })}</span>
                </button>
              </nav>

              {mobileDashboardTab === 'active' && (
                <section
                  className="active-members-panel mobile-active-members-panel"
                  aria-label={t('Active members')}
                >
                  <ActiveMembersPanelContent
                    activeMembers={activeMembers}
                    onlineMemberIds={onlineMemberIds}
                    activeMemberCount={activeMemberCount}
                    heading={t('Members ({count})', { count: activeMembers.length })}
                  />
                </section>
              )}

              {mobileDashboardTab !== 'active' && (
                <label className="dashboard-mobile-search">
                  <Search size={14} aria-hidden="true" />
                  <input
                    type="search"
                    aria-label={t('Search {platform} email addresses', {
                      platform: mobileDashboardTab.toUpperCase(),
                    })}
                    placeholder={t('Search {platform} email...', {
                      platform: mobileDashboardTab.toUpperCase(),
                    })}
                    value={mobileSearchTerm}
                    onChange={(event) => {
                      setMobileSearchTerm(event.currentTarget.value)
                    }}
                  />
                </label>
              )}

              <div className="account-content">
                {realtimeError && (
                  <p className="dashboard-data-status" role="status">
                    {t('Live account updates are temporarily unavailable.')}
                  </p>
                )}
                {presenceError && (
                  <p className="dashboard-data-status" role="status">
                    {t('Live online-member updates are temporarily unavailable.')}
                  </p>
                )}
                {availabilityError && (
                  <p className="dashboard-data-status" role="alert">
                    {t('Upcoming account availability could not be scheduled: {error}', {
                      error: availabilityError,
                    })}
                    <button onClick={() => void refreshAccounts()} type="button">
                      {t('Try again')}
                    </button>
                  </p>
                )}

                {(loadError || actionError) && (
                  <p className="dashboard-data-status" role="alert">
                    {loadError
                      ? t('Unable to load voting accounts.')
                      : t('The account update could not be completed.')}
                    {loadError && (
                      <button onClick={() => void refreshAccounts()} type="button">
                        {t('Try again')}
                      </button>
                    )}
                  </p>
                )}
                {loading && (
                  <div
                    className="account-lists account-lists-skeleton"
                    role="status"
                    aria-label={t('Loading voting accounts…')}
                    aria-busy="true"
                  >
                    {(['tbo', 'line'] as const).map((platform) => (
                      <div
                        aria-hidden="true"
                        className={`account-list-skeleton account-list-skeleton--${platform}`}
                        key={platform}
                      >
                        <span className="account-list-skeleton-heading" />
                        {Array.from({ length: 7 }, (_, index) => (
                          <span className="account-list-skeleton-row" key={index}>
                            <span />
                            <span />
                          </span>
                        ))}
                      </div>
                    ))}
                  </div>
                )}

                {!loading &&
                  (loadedAccountQueryKey === accountQueryKey || !loadError) && (
                    <div className="account-lists">
                      <AccountVoteList
                        title={t('TBO Gmail')}
                        totalCount={accountCounts.tbo}
                        platform="tbo"
                        accounts={tboVisible}
                        emailCharacterLimit={isMobileViewport ? 20 : undefined}
                        searchTerm={tboSearchTerm}
                        onSearchChange={
                          isMobileViewport
                            ? undefined
                            : (value) => {
                                setTboEmailSearch(value)
                              }
                        }
                        emptyMessage={
                          tboSearchTerm.trim()
                            ? t('No email addresses match your search.')
                            : undefined
                        }
                        onCopyEmail={copyEmail}
                        onMarkVoted={(id) => void markVoted(id)}
                        onRemoveAccount={removeAccount}
                      />
                      <AccountVoteList
                        title={t('LINE Gmail')}
                        totalCount={accountCounts.line}
                        platform="line"
                        accounts={lineVisible}
                        emailCharacterLimit={isMobileViewport ? 20 : undefined}
                        searchTerm={lineSearchTerm}
                        onSearchChange={
                          isMobileViewport
                            ? undefined
                            : (value) => {
                                setLineEmailSearch(value)
                              }
                        }
                        emptyMessage={
                          lineSearchTerm.trim()
                            ? t('No email addresses match your search.')
                            : undefined
                        }
                        onCopyEmail={copyEmail}
                        onMarkVoted={(id) => void markVoted(id)}
                        onRemoveAccount={removeAccount}
                      />
                    </div>
                  )}
              </div>

              <footer className="table-footer">
                <p>
                  {t('Showing {start}–{end} of {count} records', {
                    start: rangeStart,
                    end: rangeEnd,
                    count: paginationCount,
                  })}
                </p>
                <label>
                  {t('Rows:')}
                  <select
                    value={rowsPerPage}
                    onChange={(event) => {
                      setRowsPerPage(Number(event.target.value))
                      setPage(1)
                    }}
                  >
                    <option value={13}>13</option>
                    <option value={10}>10</option>
                    <option value={20}>20</option>
                    <option value={35}>35</option>
                  </select>
                </label>
                <nav className="pagination" aria-label={t('Pagination')}>
                  <button
                    type="button"
                    aria-label={t('Previous page')}
                    disabled={safePage === 1}
                    onClick={() => setPage((value) => Math.max(1, value - 1))}
                  >
                    <ChevronLeft size={16} />
                  </button>
                  {visiblePages.map((number) => (
                    <button
                      key={number}
                      type="button"
                      className={number === safePage ? 'is-active' : ''}
                      aria-current={number === safePage ? 'page' : undefined}
                      onClick={() => setPage(number)}
                    >
                      {number}
                    </button>
                  ))}
                  <button
                    type="button"
                    aria-label={t('Next page')}
                    disabled={safePage === totalPages}
                    onClick={() => setPage((value) => Math.min(totalPages, value + 1))}
                  >
                    <ChevronRight size={16} />
                  </button>
                </nav>
              </footer>
            </section>
          </div>

          <aside className="active-members-panel" aria-label={t('Active members')}>
            <ActiveMembersPanelContent
              activeMembers={activeMembers}
              onlineMemberIds={onlineMemberIds}
              activeMemberCount={activeMemberCount}
              heading={t('Members ({count})', { count: activeMembers.length })}
            />
          </aside>
        </div>
      </section>
      {isHistoryOpen && (
        <VotingHistorySheet onClose={() => navigate('/dashboard', { replace: true })} />
      )}
    </main>
  )
}

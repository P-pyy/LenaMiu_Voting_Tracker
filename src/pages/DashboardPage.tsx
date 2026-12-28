import { ChevronLeft, ChevronRight, History, Search } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import AccountVoteList from '../components/dashboard/AccountVoteList'
import DashboardSidebar from '../components/dashboard/DashboardSidebar'
import VotingHistorySheet from '../components/dashboard/VotingHistorySheet'
import { supabase } from '../lib/supabase'
import { useAuth } from '../contexts/useAuth'
import { getAllTimeLeaderboardVoteTotals } from '../services/leaderboard'
import {
  getDailyVotingAccountActivity,
  listVotingAccounts,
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
  touchMemberPresence,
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

function formatOfflineDuration(
  lastSeenAt: string | null,
  now: number,
  t: (message: string, values?: Record<string, string | number>) => string,
): string {
  if (!lastSeenAt) return t('Offline')
  const elapsed = now - Date.parse(lastSeenAt)
  if (!Number.isFinite(elapsed) || elapsed < 1_000) return t('{count}s ago', { count: 0 })
  const seconds = Math.floor(elapsed / 1_000)
  if (seconds < 60) return t('{count}s ago', { count: seconds })
  const minutes = Math.floor(elapsed / 60_000)
  if (minutes < 60) return t('{count}m ago', { count: minutes })
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return t('{count}h ago', { count: hours })
  const days = Math.floor(hours / 24)
  if (days < 30) return t('{count}d ago', { count: days })
  return t('{count}mo ago', { count: Math.floor(days / 30) })
}

function isMemberRecentlySeen(member: ApprovedVoterAccount, now: number): boolean {
  if (!member.last_seen_at) return false
  const elapsed = now - Date.parse(member.last_seen_at)
  return Number.isFinite(elapsed) && elapsed >= -60_000 && elapsed < 5 * 60_000
}

interface ActiveMembersPanelContentProps {
  activeMembers: ApprovedVoterAccount[]
  onlineMemberIds: Set<string>
  activeMemberCount: number
  presenceNow: number
  heading: string
}

function ActiveMembersPanelContent({
  activeMembers,
  onlineMemberIds,
  activeMemberCount,
  presenceNow,
  heading,
}: ActiveMembersPanelContentProps) {
  const { t } = useLanguage()
  const orderedMembers = [...activeMembers].sort((left, right) => {
    const leftOnline =
      onlineMemberIds.has(left.id) || isMemberRecentlySeen(left, presenceNow)
    const rightOnline =
      onlineMemberIds.has(right.id) || isMemberRecentlySeen(right, presenceNow)
    if (leftOnline !== rightOnline) return leftOnline ? -1 : 1
    if (leftOnline) return left.x_username.localeCompare(right.x_username)
    const leftLastSeen = left.last_seen_at
      ? Date.parse(left.last_seen_at)
      : Number.NEGATIVE_INFINITY
    const rightLastSeen = right.last_seen_at
      ? Date.parse(right.last_seen_at)
      : Number.NEGATIVE_INFINITY
    const leftActivity = Number.isFinite(leftLastSeen)
      ? leftLastSeen
      : Number.NEGATIVE_INFINITY
    const rightActivity = Number.isFinite(rightLastSeen)
      ? rightLastSeen
      : Number.NEGATIVE_INFINITY
    if (leftActivity !== rightActivity) return rightActivity - leftActivity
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
          const online =
            onlineMemberIds.has(member.id) || isMemberRecentlySeen(member, presenceNow)
          const offlineDuration = formatOfflineDuration(
            member.last_seen_at ?? null,
            presenceNow,
            t,
          )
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
              {!online && (
                <span className="active-member-offline">
                  {offlineDuration === t('Offline')
                    ? t('Offline')
                    : t('Offline · {duration}', { duration: offlineDuration })}
                </span>
              )}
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

function filterAccountsByEmail(
  accounts: VotingAccountListItem[],
  searchTerm: string,
): VotingAccountListItem[] {
  const normalizedSearchTerm = searchTerm.trim().toLowerCase()
  if (!normalizedSearchTerm) return accounts
  return accounts.filter((account) =>
    account.email.toLowerCase().includes(normalizedSearchTerm),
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
  const [isMobileViewport, setIsMobileViewport] = useState(
    () => typeof window !== 'undefined' && window.innerWidth <= 640,
  )
  const [rowsPerPage, setRowsPerPage] = useState(13)
  const [page, setPage] = useState(1)
  const [accounts, setAccounts] = useState<VotingAccountListItem[]>([])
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
  const [activeMembers, setActiveMembers] = useState<ApprovedVoterAccount[]>([])
  const [onlineMemberIds, setOnlineMemberIds] = useState<Set<string>>(new Set())
  const [presenceNow, setPresenceNow] = useState(() => Date.now())
  const mountedRef = useRef(false)
  const requestIdRef = useRef(0)

  useEffect(() => {
    const timer = window.setInterval(() => setPresenceNow(Date.now()), 30_000)
    return () => window.clearInterval(timer)
  }, [])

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

  const refreshAccounts = useCallback(async () => {
    const requestId = ++requestIdRef.current
    const [accountsResult, activityResult, voteTotalsResult] = await Promise.allSettled([
      listVotingAccounts(),
      getDailyVotingAccountActivity(),
      getAllTimeLeaderboardVoteTotals(),
    ])

    if (!mountedRef.current || requestId !== requestIdRef.current) return

    if (accountsResult.status === 'fulfilled') {
      setAccounts(accountsResult.value)
      setLoadError('')
    } else {
      setLoadError(
        getFailureMessage(accountsResult.reason, 'Unable to load voting accounts.'),
      )
    }

    if (activityResult.status === 'fulfilled') {
      setDailyActivity(activityResult.value)
      setActivityLoadError('')
    } else {
      setActivityLoadError(getDailyActivityFailureMessage(activityResult.reason))
    }

    if (voteTotalsResult.status === 'fulfilled') {
      setLeaderboardVoteTotals(voteTotalsResult.value)
      setVoteTotalsLoadError('')
    } else {
      setVoteTotalsLoadError(
        getFailureMessage(voteTotalsResult.reason, 'Unable to load vote totals.'),
      )
    }
    setLoading(false)
  }, [])

  const refreshDashboardAfterDailyReset = useCallback(async () => {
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
    await refreshAccounts()
  }, [refreshAccounts])

  useEffect(() => {
    mountedRef.current = true
    void Promise.resolve().then(refreshDashboardAfterDailyReset)

    const unsubscribe = subscribeToDashboardVotingAccountChanges(
      () => void refreshAccounts(),
      (status, error) => {
        if (!mountedRef.current) return
        setRealtimeError(
          status === 'disconnected' ? (error?.message ?? 'Connection failed.') : '',
        )
        if (status === 'connected') void refreshAccounts()
      },
    )
    const stopDailyRefresh = scheduleDailyLineVoteRefresh(refreshDashboardAfterDailyReset)
    const stopActivityRefresh = scheduleDailyVotingActivityRefresh(() => {
      void refreshAccounts()
    })

    return () => {
      mountedRef.current = false
      unsubscribe()
      stopDailyRefresh()
      stopActivityRefresh()
    }
  }, [refreshAccounts, refreshDashboardAfterDailyReset, t])

  useEffect(() => {
    let active = true
    const refreshMembers = async () => {
      try {
        const members = await listApprovedVoterAccounts()
        if (active) setActiveMembers(members)
      } catch {
        if (active) setActiveMembers([])
      }
    }

    void refreshMembers()
    const unsubscribeProfiles = subscribeToApprovedVoterAccountChanges(
      () => void refreshMembers(),
      () => {},
    )

    return () => {
      active = false
      unsubscribeProfiles()
    }
  }, [])

  useEffect(() => {
    const client = supabase
    if (!client || !profile) return

    let active = true
    let syncTimer: number | undefined
    const channel = client.channel('active-members-dashboard', {
      config: { presence: { key: profile.id } },
    })

    const syncPresence = () => {
      if (syncTimer) window.clearTimeout(syncTimer)
      syncTimer = window.setTimeout(() => {
        if (!active) return
        const state = channel.presenceState() as Record<
          string,
          Array<{ profile_id?: string }>
        >
        const ids = new Set<string>()
        for (const entries of Object.values(state)) {
          for (const entry of entries) {
            if (entry.profile_id) ids.add(entry.profile_id)
          }
        }
        setOnlineMemberIds((current) => {
          if (
            current.size === ids.size &&
            [...ids].every((memberId) => current.has(memberId))
          ) {
            return current
          }
          return ids
        })
      }, 500)
    }

    channel.on('presence', { event: 'sync' }, syncPresence)
    channel.on('presence', { event: 'join' }, syncPresence)
    channel.on('presence', { event: 'leave' }, syncPresence)
    void channel.subscribe((status) => {
      if (!active || status !== 'SUBSCRIBED') return
      void channel.track({ profile_id: profile.id, username: profile.x_username })
      void touchMemberPresence(profile.id).catch(() => undefined)
    })

    return () => {
      active = false
      if (syncTimer) window.clearTimeout(syncTimer)
      void channel.untrack()
      void client.removeChannel(channel)
    }
  }, [profile])

  const tboAccounts = accounts.filter(
    (account) => account.platform === 'tbo' && !account.vote_completed,
  )
  const lineAccounts = accounts.filter(
    (account) => account.platform === 'line' && !account.vote_completed,
  )
  const availableTboAccountCount = tboAccounts.filter(
    (account) => account.review_status === 'active',
  ).length
  const availableLineAccountCount = lineAccounts.filter(
    (account) => account.review_status === 'active',
  ).length
  const tboSearchTerm = isMobileViewport ? mobileSearchTerm : tboEmailSearch
  const lineSearchTerm = isMobileViewport ? mobileSearchTerm : lineEmailSearch
  const filteredTboAccounts = filterAccountsByEmail(tboAccounts, tboSearchTerm)
  const filteredLineAccounts = filterAccountsByEmail(lineAccounts, lineSearchTerm)
  const maxPlatformRows = Math.max(
    filteredTboAccounts.length,
    filteredLineAccounts.length,
  )
  const mobilePageRows =
    mobileDashboardTab === 'line' ? filteredLineAccounts : filteredTboAccounts
  const paginationCount = isMobileViewport
    ? mobileDashboardTab === 'active'
      ? 0
      : mobilePageRows.length
    : maxPlatformRows
  const pageSize = isMobileViewport ? 20 : rowsPerPage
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
  const tboVisible = filteredTboAccounts.slice(pageStart, pageStart + pageSize)
  const lineVisible = filteredLineAccounts.slice(pageStart, pageStart + pageSize)
  const rangeStart = paginationCount === 0 ? 0 : pageStart + 1
  const rangeEnd = Math.min(pageStart + pageSize, paginationCount)
  const activeMemberCount = activeMembers.filter(
    (member) =>
      onlineMemberIds.has(member.id) || isMemberRecentlySeen(member, presenceNow),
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
      await refreshAccounts()
    } catch (voteFailure: unknown) {
      await refreshAccounts()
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
      await refreshAccounts()
      return true
    } catch (removeFailure: unknown) {
      await refreshAccounts()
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
                <p className="dashboard-data-error" role="alert">
                  {[
                    activityLoadError &&
                      t("Today's activity: {error}", { error: activityLoadError }),
                    voteTotalsLoadError &&
                      t('Vote totals: {error}', { error: voteTotalsLoadError }),
                  ]
                    .filter(Boolean)
                    .join(' ')}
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
                      {activityLoadError ? t('Unavailable') : dailyActivity.tboUsedToday}
                    </dd>
                  </div>
                  <div>
                    <dt>{t('Total Votes')}</dt>
                    <dd>
                      {voteTotalsLoadError ? t('Unavailable') : leaderboardVoteTotals.tbo}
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
                      {activityLoadError ? t('Unavailable') : dailyActivity.lineUsedToday}
                    </dd>
                  </div>
                  <div>
                    <dt>{t('Total Votes')}</dt>
                    <dd>
                      {voteTotalsLoadError
                        ? t('Unavailable')
                        : leaderboardVoteTotals.line}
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
                    setPage(1)
                  }}
                >
                  TBO ({tboAccounts.length})
                </button>
                <button
                  type="button"
                  aria-pressed={mobileDashboardTab === 'line'}
                  onClick={() => {
                    setMobileDashboardTab('line')
                    setMobileSearchTerm('')
                    setPage(1)
                  }}
                >
                  LINE ({lineAccounts.length})
                </button>
                <button
                  type="button"
                  aria-pressed={mobileDashboardTab === 'active'}
                  onClick={() => {
                    setMobileDashboardTab('active')
                    setMobileSearchTerm('')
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
                    presenceNow={presenceNow}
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
                      setPage(1)
                    }}
                  />
                </label>
              )}

              <div className="account-content">
                {realtimeError && (
                  <p className="dashboard-data-error" role="alert">
                    {t('Live updates unavailable: {error}', {
                      error: t(realtimeError),
                    })}
                  </p>
                )}

                {(loadError || actionError) && (
                  <p className="dashboard-data-error" role="alert">
                    {t(actionError || loadError)}
                  </p>
                )}
                {loading && <p role="status">{t('Loading voting accounts…')}</p>}

                {!loading && !loadError && (
                  <div className="account-lists">
                    <AccountVoteList
                      title={t('TBO Gmail')}
                      totalCount={tboAccounts.length}
                      platform="tbo"
                      accounts={tboVisible}
                      emailCharacterLimit={isMobileViewport ? 20 : undefined}
                      searchTerm={tboSearchTerm}
                      onSearchChange={
                        isMobileViewport
                          ? undefined
                          : (value) => {
                              setTboEmailSearch(value)
                              setPage(1)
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
                      totalCount={lineAccounts.length}
                      platform="line"
                      accounts={lineVisible}
                      emailCharacterLimit={isMobileViewport ? 20 : undefined}
                      searchTerm={lineSearchTerm}
                      onSearchChange={
                        isMobileViewport
                          ? undefined
                          : (value) => {
                              setLineEmailSearch(value)
                              setPage(1)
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
              presenceNow={presenceNow}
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

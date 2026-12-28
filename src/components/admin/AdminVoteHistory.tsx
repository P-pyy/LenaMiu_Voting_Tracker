import { CalendarDays, ChevronLeft, ChevronRight, History, Search } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import {
  ADMIN_VOTE_HISTORY_PAGE_SIZE,
  listLeaderboardVotes,
} from '../../services/leaderboard'
import type { LeaderboardVote } from '../../services/leaderboard'
import type { AccountPlatform } from '../../types/dashboard'
import { languageLocales, useLanguage } from '../../contexts/LanguageContext'

interface AdminVoteHistoryProps {
  refreshVersion: number
  page: number
  onPageChange: (page: number) => void
}

export default function AdminVoteHistory({
  refreshVersion,
  page,
  onPageChange,
}: AdminVoteHistoryProps) {
  const { language, t } = useLanguage()
  const locale = languageLocales[language]
  const [votes, setVotes] = useState<LeaderboardVote[]>([])
  const [totalCount, setTotalCount] = useState(0)
  const [recordCount, setRecordCount] = useState(0)
  const [completedQueryKey, setCompletedQueryKey] = useState('')
  const [error, setError] = useState('')
  const formatDateTime = (timestamp: string) =>
    new Intl.DateTimeFormat(locale, {
      weekday: 'short',
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      timeZone: 'Asia/Manila',
    }).format(new Date(timestamp))
  const [memberSearch, setMemberSearch] = useState('')
  const [settledMemberSearch, setSettledMemberSearch] = useState('')
  const [dateFilter, setDateFilter] = useState('')
  const [platformFilter, setPlatformFilter] = useState<AccountPlatform | 'all'>('all')
  const queryKey = JSON.stringify([
    page,
    settledMemberSearch,
    dateFilter,
    platformFilter,
    refreshVersion,
  ])
  const loading = completedQueryKey !== queryKey
  const mountedRef = useRef(false)
  const requestIdRef = useRef(0)

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSettledMemberSearch(memberSearch)
      onPageChange(1)
    }, 250)
    return () => window.clearTimeout(timer)
  }, [memberSearch, onPageChange])

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      requestIdRef.current += 1
    }
  }, [])

  useEffect(() => {
    const requestId = ++requestIdRef.current
    const loadVotes = async () => {
      try {
        const result = await listLeaderboardVotes({
          page,
          pageSize: ADMIN_VOTE_HISTORY_PAGE_SIZE,
          memberSearch: settledMemberSearch,
          date: dateFilter || undefined,
          platform: platformFilter,
        })
        if (!mountedRef.current || requestId !== requestIdRef.current) return
        setTotalCount(result.totalCount)
        setRecordCount(result.recordCount)
        const lastPage = Math.max(
          1,
          Math.ceil(result.totalCount / ADMIN_VOTE_HISTORY_PAGE_SIZE),
        )
        if (page > lastPage) {
          onPageChange(lastPage)
          return
        }
        setVotes(result.votes)
        setError('')
      } catch (loadFailure: unknown) {
        if (!mountedRef.current || requestId !== requestIdRef.current) return
        setError(
          loadFailure instanceof Error
            ? loadFailure.message
            : 'Unable to load vote history.',
        )
      } finally {
        if (mountedRef.current && requestId === requestIdRef.current) {
          setCompletedQueryKey(queryKey)
        }
      }
    }

    void loadVotes()
    return () => {
      if (requestIdRef.current === requestId) requestIdRef.current += 1
    }
  }, [
    dateFilter,
    onPageChange,
    page,
    platformFilter,
    queryKey,
    refreshVersion,
    settledMemberSearch,
  ])

  const hasFilters = Boolean(
    settledMemberSearch.trim() || dateFilter || platformFilter !== 'all',
  )
  const firstRecord = totalCount === 0 ? 0 : (page - 1) * ADMIN_VOTE_HISTORY_PAGE_SIZE + 1
  const lastRecord = Math.min(page * ADMIN_VOTE_HISTORY_PAGE_SIZE, totalCount)

  return (
    <section
      className="admin-history-panel admin-vote-history-panel admin-mobile-vote-history"
      aria-labelledby="admin-mobile-vote-history-title"
    >
      <header className="admin-mobile-vote-history-heading">
        <h2 id="admin-mobile-vote-history-title">
          <History size={16} aria-hidden="true" />
          {t('Vote History')}
        </h2>
        <span className="admin-mobile-vote-history-count">
          {recordCount.toLocaleString('en-US')}
        </span>
      </header>

      <div
        className="admin-mobile-vote-history-filters"
        role="group"
        aria-label={t('Vote history filters')}
      >
        <label className="admin-mobile-vote-filter admin-mobile-vote-search-filter">
          <Search size={14} aria-hidden="true" />
          <input
            aria-label={t('Search vote history by member')}
            type="text"
            inputMode="search"
            placeholder={t('Search members')}
            value={memberSearch}
            onChange={(event) => {
              setMemberSearch(event.target.value)
            }}
          />
        </label>
        <label className="admin-mobile-vote-filter admin-mobile-vote-date-filter">
          <CalendarDays size={14} aria-hidden="true" />
          <span className="sr-only">{t('Filter votes by date')}</span>
          <input
            aria-label={t('Filter votes by date')}
            type="date"
            value={dateFilter}
            onChange={(event) => {
              setDateFilter(event.target.value)
              onPageChange(1)
            }}
          />
        </label>
        <div
          className="admin-mobile-vote-platform-filters"
          role="group"
          aria-label={t('Filter votes by platform')}
        >
          {(
            [
              ['all', t('All')],
              ['tbo', 'TBO'],
              ['line', 'LINE'],
            ] as const
          ).map(([platform, label]) => (
            <button
              key={platform}
              type="button"
              aria-pressed={platformFilter === platform}
              className={platformFilter === platform ? 'is-selected' : ''}
              onClick={() => {
                setPlatformFilter(platform)
                onPageChange(1)
              }}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {loading && <p role="status">{t('Loading vote history…')}</p>}
      {error && (
        <p className="dashboard-data-error" role="alert">
          {t(error)}
        </p>
      )}
      {!loading && !error && recordCount === 0 && !hasFilters && (
        <p className="admin-history-empty">{t('No completed votes are recorded yet.')}</p>
      )}
      {!loading && !error && totalCount === 0 && hasFilters && (
        <p className="admin-history-empty">{t('No votes match these filters.')}</p>
      )}
      {!loading && !error && votes.length > 0 && (
        <>
          <div className="admin-history-table-wrap admin-vote-history-table-wrap">
            <table
              className="admin-history-table admin-vote-history-table"
              aria-label={t('Vote history')}
            >
              <thead>
                <tr>
                  <th scope="col">{t('Voter')}</th>
                  <th scope="col">{t('Gmail')}</th>
                  <th scope="col">{t('Platform')}</th>
                  <th scope="col">{t('Day and time')}</th>
                </tr>
              </thead>
              <tbody>
                {votes.map((vote) => (
                  <tr key={`${vote.account_id}-${vote.completed_at}`}>
                    <td className="admin-vote-voter-cell">
                      @{vote.member_name}
                      {vote.member_role === 'admin' && (
                        <span className="admin-mobile-vote-admin-tag">{t('Admin')}</span>
                      )}
                    </td>
                    <td>{vote.email ?? t('Not retained')}</td>
                    <td>
                      <span
                        className="admin-mobile-vote-platform-tag"
                        data-platform={vote.platform}
                      >
                        {vote.platform === 'tbo' ? 'TBO' : 'LINE'}
                      </span>
                    </td>
                    <td>
                      <time dateTime={vote.completed_at}>
                        {formatDateTime(vote.completed_at)}
                      </time>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className="admin-mobile-vote-list" aria-label={t('Recent votes')}>
            {votes.map((vote) => (
              <li key={`${vote.account_id}-${vote.completed_at}`}>
                <div className="admin-mobile-vote-member-line">
                  <span className="admin-mobile-vote-member">
                    @{vote.member_name}
                    {vote.member_role === 'admin' && (
                      <span className="admin-mobile-vote-admin-tag">{t('Admin')}</span>
                    )}
                  </span>
                  <span
                    className="admin-mobile-vote-platform-tag"
                    data-platform={vote.platform}
                  >
                    {vote.platform === 'tbo' ? 'TBO' : 'LINE'}
                  </span>
                </div>
                <p className="admin-mobile-vote-email">
                  {vote.email ?? t('Not retained')}
                </p>
                <time className="admin-mobile-vote-time" dateTime={vote.completed_at}>
                  {formatDateTime(vote.completed_at)}
                </time>
              </li>
            ))}
          </ul>
          <footer className="admin-history-pagination">
            <p>
              {t('Showing {start}–{end} of {count} matching votes', {
                start: firstRecord,
                end: lastRecord,
                count: totalCount,
              })}
            </p>
            <nav className="pagination" aria-label={t('Vote history pagination')}>
              <button
                type="button"
                aria-label={t('Previous page')}
                disabled={page === 1 || loading}
                onClick={() => {
                  onPageChange(Math.max(1, page - 1))
                }}
              >
                <ChevronLeft size={14} aria-hidden="true" />
              </button>
              <span aria-current="page">{page}</span>
              <button
                type="button"
                aria-label={t('Next page')}
                disabled={lastRecord >= totalCount || loading}
                onClick={() => {
                  onPageChange(page + 1)
                }}
              >
                <ChevronRight size={14} aria-hidden="true" />
              </button>
            </nav>
          </footer>
        </>
      )}
    </section>
  )
}

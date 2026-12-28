import { History, X } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { AccountPlatform } from '../../types/dashboard'
import {
  listMyVotingHistoryPage,
  type PersonalVotingHistoryEntry,
  type VotingHistoryCursor,
} from '../../services/votingHistory'
import { languageLocales, useLanguage } from '../../contexts/LanguageContext'

type HistoryFilter = 'all' | AccountPlatform

const datePartsFormatter = new Intl.DateTimeFormat('en-US', {
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  timeZone: 'Asia/Manila',
})

function manilaDateKey(date: Date): string {
  const parts = datePartsFormatter.formatToParts(date)
  const value = (type: 'year' | 'month' | 'day') =>
    parts.find((part) => part.type === type)?.value
  return `${value('year')}-${value('month')}-${value('day')}`
}

function formatCompletedAt(
  timestamp: string,
  now: Date,
  locale: string,
  today: string,
  yesterday: string,
): string {
  const date = new Date(timestamp)
  const dateKey = manilaDateKey(date)
  const todayKey = manilaDateKey(now)
  const yesterdayKey = manilaDateKey(new Date(now.getTime() - 24 * 60 * 60 * 1000))
  const day = dateKey === todayKey ? today : dateKey === yesterdayKey ? yesterday : null
  const formattedDate = new Intl.DateTimeFormat(locale, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    timeZone: 'Asia/Manila',
  }).format(date)
  const formattedTime = new Intl.DateTimeFormat(locale, {
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'Asia/Manila',
  }).format(date)

  return `${day ?? formattedDate}, ${formattedTime}`
}

interface VotingHistorySheetProps {
  onClose: () => void
}

export default function VotingHistorySheet({ onClose }: VotingHistorySheetProps) {
  const { language, t } = useLanguage()
  const [entries, setEntries] = useState<PersonalVotingHistoryEntry[]>([])
  const [filter, setFilter] = useState<HistoryFilter>('all')
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [hasMore, setHasMore] = useState(false)
  const [nextCursor, setNextCursor] = useState<VotingHistoryCursor | null>(null)
  const [todayCount, setTodayCount] = useState(0)
  const [error, setError] = useState('')
  const activeRef = useRef(false)
  const requestIdRef = useRef(0)

  const loadHistory = useCallback(
    async (
      cursor: VotingHistoryCursor | null = null,
      append = false,
      includeTodayCount = false,
    ) => {
      const requestId = ++requestIdRef.current
      try {
        const result = await listMyVotingHistoryPage({
          platform: filter === 'all' ? undefined : filter,
          cursor,
          includeTodayCount,
        })
        if (!activeRef.current || requestId !== requestIdRef.current) return
        setError('')
        setEntries((current) =>
          append ? [...current, ...result.entries] : result.entries,
        )
        setHasMore(result.hasMore)
        setNextCursor(result.nextCursor)
        if (result.todayCount !== undefined) setTodayCount(result.todayCount)
      } catch (loadFailure: unknown) {
        if (!activeRef.current || requestId !== requestIdRef.current) return
        setError(
          loadFailure instanceof Error
            ? loadFailure.message
            : 'Unable to load your voting history.',
        )
      } finally {
        if (activeRef.current && requestId === requestIdRef.current) {
          setLoading(false)
          setLoadingMore(false)
        }
      }
    },
    [filter],
  )

  useEffect(() => {
    activeRef.current = true
    return () => {
      activeRef.current = false
      requestIdRef.current += 1
    }
  }, [])

  useEffect(() => {
    const requestId = ++requestIdRef.current
    const loadFirstPage = async () => {
      try {
        const result = await listMyVotingHistoryPage({
          platform: filter === 'all' ? undefined : filter,
          includeTodayCount: true,
        })
        if (!activeRef.current || requestId !== requestIdRef.current) return
        setError('')
        setEntries(result.entries)
        setHasMore(result.hasMore)
        setNextCursor(result.nextCursor)
        if (result.todayCount !== undefined) setTodayCount(result.todayCount)
      } catch (loadFailure: unknown) {
        if (!activeRef.current || requestId !== requestIdRef.current) return
        setError(
          loadFailure instanceof Error
            ? loadFailure.message
            : 'Unable to load your voting history.',
        )
      } finally {
        if (activeRef.current && requestId === requestIdRef.current) {
          setLoading(false)
          setLoadingMore(false)
        }
      }
    }

    void loadFirstPage()
    return () => {
      if (requestIdRef.current === requestId) requestIdRef.current += 1
    }
  }, [filter])

  const loadMore = () => {
    if (!nextCursor || !hasMore || loadingMore) return
    setLoadingMore(true)
    void loadHistory(nextCursor, true)
  }

  const visibleEntries =
    filter === 'all' ? entries : entries.filter((entry) => entry.platform === filter)

  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [onClose])

  return (
    <div
      className="voting-history-overlay"
      onClick={onClose}
      data-testid="voting-history-overlay"
    >
      <section
        aria-labelledby="voting-history-title"
        aria-modal="true"
        className="voting-history-sheet"
        onClick={(event) => event.stopPropagation()}
        role="dialog"
      >
        <header className="voting-history-heading">
          <span className="voting-history-mark" aria-hidden="true">
            <History size={16} />
          </span>
          <div className="voting-history-heading-copy">
            <h2 id="voting-history-title">{t('Voting History')}</h2>
            <p>{t('Votes today: {count}', { count: todayCount })}</p>
          </div>
          <button
            aria-label={t('Close voting history')}
            autoFocus
            className="voting-history-close"
            onClick={onClose}
            type="button"
          >
            <X size={16} aria-hidden="true" />
          </button>
        </header>

        <div
          aria-label={t('Filter voting history by platform')}
          className="voting-history-filters"
          role="group"
        >
          {(
            [
              ['all', t('All')],
              ['tbo', 'TBO'],
              ['line', 'LINE'],
            ] as const
          ).map(([value, label]) => (
            <button
              aria-pressed={filter === value}
              className={filter === value ? 'is-active' : ''}
              key={value}
              onClick={() => {
                if (filter === value) return
                setError('')
                setLoading(true)
                setEntries([])
                setNextCursor(null)
                setHasMore(false)
                setFilter(value)
              }}
              type="button"
            >
              {label}
            </button>
          ))}
        </div>

        <div aria-live="polite" className="voting-history-list">
          {loading && (
            <p className="voting-history-message" role="status">
              {t('Loading your voting history…')}
            </p>
          )}
          {!loading && error && entries.length === 0 && (
            <div className="voting-history-message voting-history-error">
              <p role="alert">{t(error)}</p>
              <button
                onClick={() => {
                  setError('')
                  setLoading(true)
                  void loadHistory(null, false, true)
                }}
                type="button"
              >
                {t('Try again')}
              </button>
            </div>
          )}
          {!loading && error && entries.length > 0 && (
            <p className="voting-history-message voting-history-error" role="alert">
              {t(error)}
            </p>
          )}
          {!loading && !error && visibleEntries.length === 0 && (
            <p className="voting-history-message">
              {entries.length === 0
                ? t('No votes are recorded yet.')
                : t('No votes for this platform yet.')}
            </p>
          )}
          {!loading &&
            visibleEntries.map((entry) => (
              <article className="voting-history-row" key={entry.id}>
                <img
                  alt=""
                  className={`voting-history-platform-icon is-${entry.platform}`}
                  src={`/images/mascots/${entry.platform === 'tbo' ? 'tbo' : 'line'}_logo.jpg`}
                />
                <div className="voting-history-entry">
                  <strong title={entry.email ?? undefined}>
                    {entry.email ?? t('Email unavailable')}
                  </strong>
                  <time dateTime={entry.occurred_at}>
                    {formatCompletedAt(
                      entry.occurred_at,
                      new Date(),
                      languageLocales[language],
                      t('Today'),
                      t('Yesterday'),
                    )}
                  </time>
                </div>
                <span
                  className={
                    entry.status === 'removed'
                      ? 'voting-history-status is-removed'
                      : 'voting-history-status'
                  }
                >
                  {entry.status === 'removed' ? t('Removed') : t('Voted')}
                </span>
              </article>
            ))}
          {!loading && !error && hasMore && (
            <button
              className="voting-history-load-more"
              disabled={loadingMore}
              onClick={loadMore}
              type="button"
            >
              {loadingMore ? t('Loading…') : t('Load more history')}
            </button>
          )}
        </div>
      </section>
    </div>
  )
}

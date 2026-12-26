import { History, X } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import type { AccountPlatform } from '../../types/dashboard'
import {
  listMyVotingHistory,
  type PersonalVotingHistoryEntry,
} from '../../services/votingHistory'

type HistoryFilter = 'all' | AccountPlatform

const timeFormatter = new Intl.DateTimeFormat('en-US', {
  hour: 'numeric',
  minute: '2-digit',
  timeZone: 'Asia/Manila',
})

const dateFormatter = new Intl.DateTimeFormat('en-US', {
  weekday: 'short',
  month: 'short',
  day: 'numeric',
  timeZone: 'Asia/Manila',
})

const datePartsFormatter = new Intl.DateTimeFormat('en-US', {
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  timeZone: 'Asia/Manila',
})

const todayKey = () => manilaDateKey(new Date())

function manilaDateKey(date: Date): string {
  const parts = datePartsFormatter.formatToParts(date)
  const value = (type: 'year' | 'month' | 'day') =>
    parts.find((part) => part.type === type)?.value
  return `${value('year')}-${value('month')}-${value('day')}`
}

function formatCompletedAt(timestamp: string, now: Date): string {
  const date = new Date(timestamp)
  const dateKey = manilaDateKey(date)
  const todayKey = manilaDateKey(now)
  const yesterdayKey = manilaDateKey(new Date(now.getTime() - 24 * 60 * 60 * 1000))
  const day =
    dateKey === todayKey
      ? 'Today'
      : dateKey === yesterdayKey
        ? 'Yesterday'
        : dateFormatter.format(date)

  return `${day}, ${timeFormatter.format(date)}`
}

interface VotingHistorySheetProps {
  onClose: () => void
}

export default function VotingHistorySheet({ onClose }: VotingHistorySheetProps) {
  const [entries, setEntries] = useState<PersonalVotingHistoryEntry[]>([])
  const [filter, setFilter] = useState<HistoryFilter>('all')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const loadHistory = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      setEntries(await listMyVotingHistory())
    } catch (loadFailure: unknown) {
      setError(
        loadFailure instanceof Error
          ? loadFailure.message
          : 'Unable to load your voting history.',
      )
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    let active = true
    void Promise.resolve().then(() => {
      if (active) void loadHistory()
    })
    return () => {
      active = false
    }
  }, [loadHistory])

  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [onClose])

  const todayCount = useMemo(() => {
    const today = todayKey()
    return entries.filter(
      (entry) =>
        entry.status === 'voted' && manilaDateKey(new Date(entry.occurred_at)) === today,
    ).length
  }, [entries])
  const visibleEntries =
    filter === 'all' ? entries : entries.filter((entry) => entry.platform === filter)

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
            <h2 id="voting-history-title">Voting History</h2>
            <p>
              {todayCount} {todayCount === 1 ? 'vote' : 'votes'} today
            </p>
          </div>
          <button
            aria-label="Close voting history"
            autoFocus
            className="voting-history-close"
            onClick={onClose}
            type="button"
          >
            <X size={16} aria-hidden="true" />
          </button>
        </header>

        <div
          aria-label="Filter voting history by platform"
          className="voting-history-filters"
          role="group"
        >
          {(
            [
              ['all', 'All'],
              ['tbo', 'TBO'],
              ['line', 'LINE'],
            ] as const
          ).map(([value, label]) => (
            <button
              aria-pressed={filter === value}
              className={filter === value ? 'is-active' : ''}
              key={value}
              onClick={() => setFilter(value)}
              type="button"
            >
              {label}
            </button>
          ))}
        </div>

        <div aria-live="polite" className="voting-history-list">
          {loading && (
            <p className="voting-history-message" role="status">
              Loading your voting history…
            </p>
          )}
          {!loading && error && (
            <div className="voting-history-message voting-history-error">
              <p role="alert">{error}</p>
              <button onClick={() => void loadHistory()} type="button">
                Try again
              </button>
            </div>
          )}
          {!loading && !error && visibleEntries.length === 0 && (
            <p className="voting-history-message">
              {entries.length === 0
                ? 'No votes are recorded yet.'
                : 'No votes for this platform yet.'}
            </p>
          )}
          {!loading &&
            !error &&
            visibleEntries.map((entry) => (
              <article className="voting-history-row" key={entry.id}>
                <img
                  alt=""
                  className={`voting-history-platform-icon is-${entry.platform}`}
                  src={`/images/mascots/${entry.platform === 'tbo' ? 'tbo' : 'line'}_logo.jpg`}
                />
                <div className="voting-history-entry">
                  <strong title={entry.email ?? undefined}>
                    {entry.email ?? 'Email unavailable'}
                  </strong>
                  <time dateTime={entry.occurred_at}>
                    {formatCompletedAt(entry.occurred_at, new Date())}
                  </time>
                </div>
                <span
                  className={
                    entry.status === 'removed'
                      ? 'voting-history-status is-removed'
                      : 'voting-history-status'
                  }
                >
                  {entry.status === 'removed' ? 'Removed' : 'Voted'}
                </span>
              </article>
            ))}
        </div>
      </section>
    </div>
  )
}

import { CalendarDays, History, Search } from 'lucide-react'
import { useState } from 'react'
import type { LeaderboardVote } from '../../services/leaderboard'
import type { AccountPlatform } from '../../types/dashboard'
import { languageLocales, useLanguage } from '../../contexts/LanguageContext'

interface AdminVoteHistoryProps {
  votes: LeaderboardVote[]
  loading: boolean
  error: string
}

const newestFirst = (left: string, right: string) =>
  new Date(right).getTime() - new Date(left).getTime()

const manilaDateKeyFormatter = new Intl.DateTimeFormat('en-US', {
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  timeZone: 'Asia/Manila',
})

const manilaDateKey = (timestamp: string) => {
  const parts = manilaDateKeyFormatter.formatToParts(new Date(timestamp))
  const year = parts.find((part) => part.type === 'year')?.value
  const month = parts.find((part) => part.type === 'month')?.value
  const day = parts.find((part) => part.type === 'day')?.value

  return `${year}-${month}-${day}`
}

export default function AdminVoteHistory({
  votes,
  loading,
  error,
}: AdminVoteHistoryProps) {
  const { language, t } = useLanguage()
  const locale = languageLocales[language]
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
  const recentVotes = [...votes].sort((left, right) =>
    newestFirst(left.completed_at, right.completed_at),
  )
  const [memberSearch, setMemberSearch] = useState('')
  const [dateFilter, setDateFilter] = useState('')
  const [platformFilter, setPlatformFilter] = useState<AccountPlatform | 'all'>('all')
  const normalizedMemberSearch = memberSearch.trim().replace(/^@/, '').toLowerCase()
  const filteredVotes = recentVotes.filter(
    (vote) =>
      (!normalizedMemberSearch ||
        vote.member_name.toLowerCase().includes(normalizedMemberSearch)) &&
      (!dateFilter || manilaDateKey(vote.completed_at) === dateFilter) &&
      (platformFilter === 'all' || vote.platform === platformFilter),
  )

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
          {recentVotes.length.toLocaleString('en-US')}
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
            onChange={(event) => setMemberSearch(event.target.value)}
          />
        </label>
        <label className="admin-mobile-vote-filter admin-mobile-vote-date-filter">
          <CalendarDays size={14} aria-hidden="true" />
          <span className="sr-only">{t('Filter votes by date')}</span>
          <input
            aria-label={t('Filter votes by date')}
            type="date"
            value={dateFilter}
            onChange={(event) => setDateFilter(event.target.value)}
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
              onClick={() => setPlatformFilter(platform)}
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
      {!loading && !error && recentVotes.length === 0 && (
        <p className="admin-history-empty">{t('No completed votes are recorded yet.')}</p>
      )}
      {!loading && !error && recentVotes.length > 0 && filteredVotes.length === 0 && (
        <p className="admin-history-empty">{t('No votes match these filters.')}</p>
      )}
      {!loading && !error && filteredVotes.length > 0 && (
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
                {filteredVotes.map((vote) => (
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
            {filteredVotes.map((vote) => (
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
        </>
      )}
    </section>
  )
}

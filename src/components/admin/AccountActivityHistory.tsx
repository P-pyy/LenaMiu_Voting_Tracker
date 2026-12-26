import { CalendarDays, ChevronDown, History, Users } from 'lucide-react'
import { useState } from 'react'
import type { LeaderboardVote } from '../../services/leaderboard'
import type { AccountPlatform, RemovedVotingAccount } from '../../types/dashboard'
import { accountRemovalReasonLabels } from '../../types/dashboard'

interface AccountActivityHistoryProps {
  votes: LeaderboardVote[]
  removals: RemovedVotingAccount[]
  loading: boolean
  error: string
}

const manilaDateTime = new Intl.DateTimeFormat('en-PH', {
  weekday: 'short',
  year: 'numeric',
  month: 'short',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
  timeZone: 'Asia/Manila',
})

const formatDateTime = (timestamp: string) => manilaDateTime.format(new Date(timestamp))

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

export default function AccountActivityHistory({
  votes,
  removals,
  loading,
  error,
}: AccountActivityHistoryProps) {
  const recentVotes = [...votes].sort((left, right) =>
    newestFirst(left.completed_at, right.completed_at),
  )
  const recentRemovals = [...removals].sort((left, right) =>
    newestFirst(left.removed_at, right.removed_at),
  )
  const [memberFilter, setMemberFilter] = useState('')
  const [dateFilter, setDateFilter] = useState('')
  const [platformFilter, setPlatformFilter] = useState<AccountPlatform | 'all'>('all')
  const members = Array.from(
    new Map(recentVotes.map((vote) => [vote.member_id, vote.member_name])),
  ).sort((left, right) => left[1].localeCompare(right[1]))
  const filteredVotes = recentVotes.filter(
    (vote) =>
      (!memberFilter || vote.member_id === memberFilter) &&
      (!dateFilter || manilaDateKey(vote.completed_at) === dateFilter) &&
      (platformFilter === 'all' || vote.platform === platformFilter),
  )

  return (
    <section className="admin-history-grid" aria-label="Vote and removed-account history">
      <section
        className="admin-history-panel admin-vote-history-panel"
        aria-labelledby="vote-history-title"
      >
        <header className="admin-history-heading admin-vote-history-heading">
          <div className="admin-vote-history-title">
            <h2 id="vote-history-title">
              <History size={13} aria-hidden="true" />
              Vote History
            </h2>
            <span className="admin-vote-history-count">
              {recentVotes.length.toLocaleString('en-US')}
            </span>
          </div>
          <div
            className="admin-vote-history-filters"
            role="group"
            aria-label="Vote history filters"
          >
            <label className="admin-vote-history-filter admin-vote-member-filter">
              <Users size={12} aria-hidden="true" />
              <span className="sr-only">Filter votes by member</span>
              <select
                aria-label="Filter votes by member"
                value={memberFilter}
                onChange={(event) => setMemberFilter(event.target.value)}
              >
                <option value="">Members</option>
                {members.map(([memberId, memberName]) => (
                  <option key={memberId} value={memberId}>
                    @{memberName}
                  </option>
                ))}
              </select>
              <ChevronDown size={11} aria-hidden="true" />
            </label>
            <label className="admin-vote-history-filter admin-vote-date-filter">
              <CalendarDays size={12} aria-hidden="true" />
              <span className="sr-only">Filter votes by date</span>
              <input
                aria-label="Filter votes by date"
                type="date"
                value={dateFilter}
                onChange={(event) => setDateFilter(event.target.value)}
              />
            </label>
            <div
              className="admin-vote-platform-filters"
              role="group"
              aria-label="Filter votes by platform"
            >
              {(
                [
                  ['all', 'All'],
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
        </header>
        {loading && <p role="status">Loading vote history…</p>}
        {error && (
          <p className="dashboard-data-error" role="alert">
            {error}
          </p>
        )}
        {!loading && !error && recentVotes.length === 0 && (
          <p className="admin-history-empty">No completed votes are recorded yet.</p>
        )}
        {!loading && !error && recentVotes.length > 0 && filteredVotes.length === 0 && (
          <p className="admin-history-empty">No votes match these filters.</p>
        )}
        {!loading && !error && filteredVotes.length > 0 && (
          <div className="admin-history-table-wrap admin-vote-history-table-wrap">
            <table
              className="admin-history-table admin-vote-history-table"
              aria-label="Vote history"
            >
              <thead>
                <tr>
                  <th scope="col">Voter</th>
                  <th scope="col">Gmail</th>
                  <th scope="col">Platform</th>
                  <th scope="col">Day and time</th>
                </tr>
              </thead>
              <tbody>
                {filteredVotes.map((vote) => (
                  <tr key={`${vote.account_id}-${vote.completed_at}`}>
                    <td className="admin-vote-voter-cell">
                      @{vote.member_name}
                      {vote.member_role === 'admin' && (
                        <>
                          {' '}
                          <span className="admin-vote-member-badge">Admin</span>
                        </>
                      )}
                    </td>
                    <td>{vote.email ?? 'Not retained'}</td>
                    <td>
                      <span
                        className="admin-vote-platform-tag"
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
        )}
      </section>

      <section
        className="admin-history-panel"
        aria-labelledby="removed-account-history-title"
      >
        <header className="admin-history-heading">
          <div>
            <h2 id="removed-account-history-title">Removed Account History</h2>
            <p>
              Removed Gmail addresses, reasons, and who removed them. Times are shown in
              Asia/Manila.
            </p>
          </div>
          <strong>{recentRemovals.length}</strong>
        </header>
        {loading && <p role="status">Loading removed account history…</p>}
        {error && (
          <p className="dashboard-data-error" role="alert">
            {error}
          </p>
        )}
        {!loading && !error && recentRemovals.length === 0 && (
          <p className="admin-history-empty">No accounts have been removed.</p>
        )}
        {!loading && !error && recentRemovals.length > 0 && (
          <div className="admin-history-table-wrap">
            <table className="admin-history-table" aria-label="Removed account history">
              <thead>
                <tr>
                  <th scope="col">Removed by</th>
                  <th scope="col">Gmail</th>
                  <th scope="col">Platform</th>
                  <th scope="col">Reason</th>
                  <th scope="col">Day and time</th>
                </tr>
              </thead>
              <tbody>
                {recentRemovals.map((removal) => (
                  <tr key={removal.id}>
                    <td>@{removal.removed_by_username}</td>
                    <td>{removal.email}</td>
                    <td>{removal.platform === 'tbo' ? 'TBO' : 'LINE'}</td>
                    <td>{accountRemovalReasonLabels[removal.reason]}</td>
                    <td>
                      <time dateTime={removal.removed_at}>
                        {formatDateTime(removal.removed_at)}
                      </time>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </section>
  )
}

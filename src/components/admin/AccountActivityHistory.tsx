import type { LeaderboardSubmission, LeaderboardVote } from '../../services/leaderboard'
import type { RemovedVotingAccount } from '../../types/dashboard'
import { accountRemovalReasonLabels } from '../../types/dashboard'

interface AccountActivityHistoryProps {
  votes: LeaderboardVote[]
  submissions: LeaderboardSubmission[]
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

export default function AccountActivityHistory({
  votes,
  submissions,
  removals,
  loading,
  error,
}: AccountActivityHistoryProps) {
  const recentVotes = [...votes].sort((left, right) =>
    newestFirst(left.completed_at, right.completed_at),
  )
  const recentSubmissions = [...submissions].sort((left, right) =>
    newestFirst(left.submitted_at, right.submitted_at),
  )
  const recentRemovals = [...removals].sort((left, right) =>
    newestFirst(left.removed_at, right.removed_at),
  )

  return (
    <section className="admin-history-grid" aria-label="Account activity history">
      <section className="admin-history-panel" aria-labelledby="vote-history-title">
        <header className="admin-history-heading">
          <div>
            <h2 id="vote-history-title">Vote History</h2>
            <p>
              Lifetime events stay after TBO deletion and LINE's daily 1:00 a.m. reset.
              Times are shown in Asia/Manila.
            </p>
          </div>
          <strong>{recentVotes.length}</strong>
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
        {!loading && !error && recentVotes.length > 0 && (
          <div className="admin-history-table-wrap">
            <table className="admin-history-table" aria-label="Vote history">
              <thead>
                <tr>
                  <th scope="col">Voter</th>
                  <th scope="col">Gmail</th>
                  <th scope="col">Platform</th>
                  <th scope="col">Day and time</th>
                </tr>
              </thead>
              <tbody>
                {recentVotes.map((vote) => (
                  <tr key={`${vote.account_id}-${vote.completed_at}`}>
                    <td>@{vote.member_name}</td>
                    <td>{vote.email ?? 'Not retained'}</td>
                    <td>{vote.platform === 'tbo' ? 'TBO' : 'LINE'}</td>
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

      <section className="admin-history-panel" aria-labelledby="submission-history-title">
        <header className="admin-history-heading">
          <div>
            <h2 id="submission-history-title">Account Submission History</h2>
            <p>Submission records stay separate from deletable account rows.</p>
          </div>
          <strong>{recentSubmissions.length}</strong>
        </header>
        {loading && <p role="status">Loading submission history…</p>}
        {error && (
          <p className="dashboard-data-error" role="alert">
            {error}
          </p>
        )}
        {!loading && !error && recentSubmissions.length === 0 && (
          <p className="admin-history-empty">No account submissions are recorded yet.</p>
        )}
        {!loading && !error && recentSubmissions.length > 0 && (
          <div className="admin-history-table-wrap">
            <table
              className="admin-history-table"
              aria-label="Account submission history"
            >
              <thead>
                <tr>
                  <th scope="col">Submitted by (admin)</th>
                  <th scope="col">Platform</th>
                  <th scope="col">Day and time</th>
                </tr>
              </thead>
              <tbody>
                {recentSubmissions.map((submission) => (
                  <tr key={submission.account_id}>
                    <td>@{submission.member_name}</td>
                    <td>{submission.platform === 'tbo' ? 'TBO' : 'LINE'}</td>
                    <td>
                      <time dateTime={submission.submitted_at}>
                        {formatDateTime(submission.submitted_at)}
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

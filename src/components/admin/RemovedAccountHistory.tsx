import type { RemovedVotingAccount } from '../../types/dashboard'
import { accountRemovalReasonLabels } from '../../types/dashboard'

interface RemovedAccountHistoryProps {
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

export default function RemovedAccountHistory({
  removals,
  loading,
  error,
}: RemovedAccountHistoryProps) {
  const recentRemovals = [...removals].sort((left, right) =>
    newestFirst(left.removed_at, right.removed_at),
  )

  return (
    <section
      className="admin-history-panel"
      aria-labelledby="removed-account-history-title"
    >
      <header className="admin-history-heading">
        <div>
          <h2 id="removed-account-history-title">Removed Account History</h2>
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
  )
}

import type { RemovedVotingAccount } from '../../types/dashboard'
import { accountRemovalReasonLabels } from '../../types/dashboard'
import { languageLocales, useLanguage } from '../../contexts/LanguageContext'

interface RemovedAccountHistoryProps {
  removals: RemovedVotingAccount[]
  loading: boolean
  error: string
}

const newestFirst = (left: string, right: string) =>
  new Date(right).getTime() - new Date(left).getTime()

export default function RemovedAccountHistory({
  removals,
  loading,
  error,
}: RemovedAccountHistoryProps) {
  const { language, t } = useLanguage()
  const formatDateTime = (timestamp: string) =>
    new Intl.DateTimeFormat(languageLocales[language], {
      weekday: 'short',
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      timeZone: 'Asia/Manila',
    }).format(new Date(timestamp))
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
          <h2 id="removed-account-history-title">{t('Removed Account History')}</h2>
        </div>
        <strong>{recentRemovals.length}</strong>
      </header>
      {loading && <p role="status">{t('Loading removed account history…')}</p>}
      {error && (
        <p className="dashboard-data-error" role="alert">
          {t(error)}
        </p>
      )}
      {!loading && !error && recentRemovals.length === 0 && (
        <p className="admin-history-empty">{t('No accounts have been removed.')}</p>
      )}
      {!loading && !error && recentRemovals.length > 0 && (
        <div className="admin-history-table-wrap">
          <table
            className="admin-history-table"
            aria-label={t('Removed account history')}
          >
            <thead>
              <tr>
                <th scope="col">{t('Removed by')}</th>
                <th scope="col">{t('Gmail')}</th>
                <th scope="col">{t('Platform')}</th>
                <th scope="col">{t('Reason')}</th>
                <th scope="col">{t('Day and time')}</th>
              </tr>
            </thead>
            <tbody>
              {recentRemovals.map((removal) => (
                <tr key={removal.id}>
                  <td>@{removal.removed_by_username}</td>
                  <td>{removal.email}</td>
                  <td>{removal.platform === 'tbo' ? 'TBO' : 'LINE'}</td>
                  <td>{t(accountRemovalReasonLabels[removal.reason])}</td>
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

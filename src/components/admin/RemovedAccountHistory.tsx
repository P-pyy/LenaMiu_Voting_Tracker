import { ChevronLeft, ChevronRight } from 'lucide-react'
import type { RemovedVotingAccount } from '../../types/dashboard'
import { accountRemovalReasonLabels } from '../../types/dashboard'
import { languageLocales, useLanguage } from '../../contexts/LanguageContext'

interface RemovedAccountHistoryProps {
  removals: RemovedVotingAccount[]
  totalCount: number
  page: number
  pageSize: number
  onPageChange: (page: number) => void
  loading: boolean
  error: string
}

export default function RemovedAccountHistory({
  removals,
  totalCount,
  page,
  pageSize,
  onPageChange,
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
  const recentRemovals = removals
  const firstRecord = totalCount === 0 ? 0 : (page - 1) * pageSize + 1
  const lastRecord = Math.min(page * pageSize, totalCount)

  return (
    <section
      className="admin-history-panel"
      aria-labelledby="removed-account-history-title"
    >
      <header className="admin-history-heading">
        <div>
          <h2 id="removed-account-history-title">{t('Removed Account History')}</h2>
        </div>
        <strong>{totalCount}</strong>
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
          <footer className="admin-history-pagination">
            <p>
              {t('Showing {start}–{end} of {count} records', {
                start: firstRecord,
                end: lastRecord,
                count: totalCount,
              })}
            </p>
            <nav
              className="pagination"
              aria-label={t('Removed account history pagination')}
            >
              <button
                type="button"
                aria-label={t('Previous page')}
                disabled={page === 1 || loading}
                onClick={() => onPageChange(Math.max(1, page - 1))}
              >
                <ChevronLeft size={14} aria-hidden="true" />
              </button>
              <span aria-current="page">{page}</span>
              <button
                type="button"
                aria-label={t('Next page')}
                disabled={lastRecord >= totalCount || loading}
                onClick={() => onPageChange(page + 1)}
              >
                <ChevronRight size={14} aria-hidden="true" />
              </button>
            </nav>
          </footer>
        </div>
      )}
    </section>
  )
}

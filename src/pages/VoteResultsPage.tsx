import { ExternalLink, RefreshCw } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import DashboardSidebar from '../components/dashboard/DashboardSidebar'
import VoteResultsSkeleton from '../components/shared/VoteResultsSkeleton'
import { languageLocales, useLanguage } from '../contexts/LanguageContext'
import {
  getLocalizedLeaderName,
  parseVoteResults,
  type VoteResultsPayload,
} from '../utils/voteResults'

const RESULTS_URL = '/api/vote-results'
const formatPercent = (value: number, locale: string, digits = 1) =>
  `${new Intl.NumberFormat(locale, {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value)}%`

function getDefaultCategoryId(categories: VoteResultsPayload['categories']): string {
  return (
    categories.find((category) => category.name === 'Couple of the Year')?.id ??
    categories[0]?.id ??
    ''
  )
}

export default function VoteResultsPage() {
  const { language, t } = useLanguage()
  const locale = languageLocales[language]
  const [eventName, setEventName] = useState('')
  const [categories, setCategories] = useState<VoteResultsPayload['categories']>([])
  const [voteLinks, setVoteLinks] = useState<VoteResultsPayload['voteLinks']>({})
  const [selectedCategoryId, setSelectedCategoryId] = useState('')
  const [categoryFilter, setCategoryFilter] = useState<'all' | 'leading' | 'second'>(
    'all',
  )
  const [lastUpdated, setLastUpdated] = useState<number | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const translateRef = useRef(t)

  useEffect(() => {
    translateRef.current = t
  }, [t])

  const loadResults = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const response = await fetch(RESULTS_URL, { cache: 'no-store' })
      if (!response.ok) {
        throw new Error(
          translateRef.current('Results page returned {status}', {
            status: response.status,
          }),
        )
      }
      const html = await response.text()
      const results = parseVoteResults(html)
      setEventName(results.eventName)
      setCategories(results.categories)
      setVoteLinks(results.voteLinks)
      setSelectedCategoryId((current) =>
        results.categories.some((category) => category.id === current)
          ? current
          : getDefaultCategoryId(results.categories),
      )
      setLastUpdated(Date.now())
    } catch (loadFailure: unknown) {
      setError(
        loadFailure instanceof Error
          ? loadFailure.message
          : 'Unable to load live results.',
      )
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void Promise.resolve().then(() => loadResults())
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') void loadResults()
    }, 5 * 60_000)
    return () => window.clearInterval(interval)
  }, [loadResults])

  const rankOneCount = categories.filter((category) => category.rank === 1).length
  const average =
    categories.length > 0
      ? categories.reduce((total, category) => total + category.combined, 0) /
        categories.length
      : 0
  const improving = categories.filter((category) => category.trend > 0).length
  const leadingCount = categories.filter((category) => category.rank === 1).length
  const secondCount = categories.filter((category) => category.rank === 2).length
  const visibleCategories = categories
    .filter((category) => {
      if (categoryFilter === 'leading') return category.rank === 1
      if (categoryFilter === 'second') return category.rank === 2
      return true
    })
    .sort(
      (left, right) =>
        (left.rank || Number.POSITIVE_INFINITY) -
        (right.rank || Number.POSITIVE_INFINITY),
    )
  const selectedCategory =
    visibleCategories.find((category) => category.id === selectedCategoryId) ??
    visibleCategories[0] ??
    null
  const selectedLeaderName = selectedCategory
    ? getLocalizedLeaderName(selectedCategory.leader, language)
    : ''
  const updatedTime = lastUpdated
    ? new Intl.DateTimeFormat(locale, {
        hour: 'numeric',
        minute: '2-digit',
        timeZone: 'Asia/Manila',
      }).format(lastUpdated)
    : ''
  const formatTrend = (value: number) =>
    `${value >= 0 ? '+' : ''}${new Intl.NumberFormat(locale, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(value)}%`

  return (
    <main className="dashboard-shell results-shell">
      <DashboardSidebar />
      <section className="dashboard-main results-main">
        <header className="results-header">
          <div className="results-page-title">
            <h1>{t('Vote Tracker')}</h1>
            <p>
              <span className="results-live-dot" aria-hidden="true" />
              {updatedTime
                ? t('Live · updated {time}', { time: updatedTime })
                : t('Live Voting Results')}
            </p>
          </div>
          <button
            type="button"
            aria-label={t('Refresh results')}
            title={t('Refresh')}
            onClick={() => void loadResults()}
            disabled={loading}
          >
            <RefreshCw size={15} className={loading ? 'is-spinning' : ''} />
          </button>
        </header>

        {error && (
          <p className="dashboard-data-error" role="alert">
            {t(error)}
          </p>
        )}
        {loading && <VoteResultsSkeleton label={t('Loading vote results')} />}

        {!loading && !error && categories.length === 0 && (
          <p className="results-empty-state" role="status">
            {t('No live category results are available right now.')}
          </p>
        )}

        {!loading && !error && selectedCategory && (
          <div className="results-data">
            <section className="results-summary-card" aria-label={t('Results overview')}>
              <div className="results-summary-heading">
                <div>
                  {eventName && <p>{t(eventName)}</p>}
                  <h2>
                    {t('Leading #1 in {count} of {total}', {
                      count: rankOneCount,
                      total: categories.length,
                    })}
                  </h2>
                </div>
                <img src="/images/mascots/lumi-mini.png" alt="" width="52" height="52" />
              </div>

              <div className="results-overview">
                <article>
                  <span>{t('#1 Lead')}</span>
                  <strong>
                    {rankOneCount}/{categories.length}
                  </strong>
                </article>
                <article>
                  <span>{t('Avg Score')}</span>
                  <strong>{formatPercent(average, locale)}</strong>
                </article>
                <article>
                  <span>{t('Rising')}</span>
                  <strong>{improving}</strong>
                </article>
              </div>

              <div className="results-vote-links">
                {voteLinks.web && (
                  <a
                    className="results-vote-link results-vote-link--web"
                    href={voteLinks.web}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <ExternalLink size={14} aria-hidden="true" />
                    {t('Vote on Web')}
                  </a>
                )}
                {voteLinks.line && (
                  <a
                    className="results-vote-link results-vote-link--line"
                    href={voteLinks.line}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <ExternalLink size={14} aria-hidden="true" />
                    {t('Vote on LINE')}
                  </a>
                )}
              </div>
            </section>

            <div
              className="results-filter-tabs"
              role="tablist"
              aria-label={t('Filter categories')}
            >
              <button
                type="button"
                role="tab"
                aria-selected={categoryFilter === 'all'}
                className={categoryFilter === 'all' ? 'is-active' : ''}
                onClick={() => setCategoryFilter('all')}
              >
                {t('All')} <span>({categories.length})</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={categoryFilter === 'leading'}
                className={categoryFilter === 'leading' ? 'is-active' : ''}
                onClick={() => setCategoryFilter('leading')}
              >
                #1 <span>({leadingCount})</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={categoryFilter === 'second'}
                className={categoryFilter === 'second' ? 'is-active' : ''}
                onClick={() => setCategoryFilter('second')}
              >
                #2 <span>({secondCount})</span>
              </button>
            </div>

            <div className="results-workspace">
              <section
                className="results-inspector"
                aria-label={t('Selected category results')}
              >
                <div className="results-inspector-top">
                  <div className="results-inspector-status">
                    <span className="results-rank-badge">
                      #{selectedCategory.rank || '—'}
                    </span>
                    <span
                      className={
                        selectedCategory.trend >= 0
                          ? 'results-trend is-up'
                          : 'results-trend is-down'
                      }
                    >
                      {formatTrend(selectedCategory.trend)}
                    </span>
                    {selectedCategory.gapPercent > 0 && (
                      <span
                        className={
                          selectedCategory.gapState === 'leading'
                            ? 'results-gap-label is-leading'
                            : 'results-gap-label is-trailing'
                        }
                      >
                        {selectedCategory.gapState === 'leading'
                          ? t('Lead +{percent}', {
                              percent: formatPercent(
                                selectedCategory.gapPercent,
                                locale,
                                2,
                              ),
                            })
                          : t('{percent} needed', {
                              percent: formatPercent(
                                selectedCategory.gapPercent,
                                locale,
                                2,
                              ),
                            })}
                      </span>
                    )}
                  </div>
                  <strong className="results-inspector-total">
                    {formatPercent(selectedCategory.combined, locale, 2)}
                  </strong>
                </div>

                <h2>{t(selectedCategory.name)}</h2>
                {selectedLeaderName && (
                  <p className="results-leader-name">{selectedLeaderName}</p>
                )}

                <div className="results-splits">
                  <div className="results-split-card">
                    <div>
                      <span>{t('Web (50%)')}</span>
                      <strong>{formatPercent(selectedCategory.web, locale, 1)}</strong>
                    </div>
                    <div className="results-split-track" aria-hidden="true">
                      <span
                        className="results-split-fill results-split-fill--web"
                        style={{
                          width: `${Math.max(0, Math.min(100, selectedCategory.web))}%`,
                        }}
                      />
                    </div>
                  </div>
                  <div className="results-split-card">
                    <div>
                      <span>{t('LINE (50%)')}</span>
                      <strong>{formatPercent(selectedCategory.line, locale, 1)}</strong>
                    </div>
                    <div className="results-split-track" aria-hidden="true">
                      <span
                        className="results-split-fill results-split-fill--line"
                        style={{
                          width: `${Math.max(0, Math.min(100, selectedCategory.line))}%`,
                        }}
                      />
                    </div>
                  </div>
                </div>

                <div className="results-standings-wrap">
                  <table className="results-standings">
                    <caption className="sr-only">
                      {t('Selected category standings')}
                    </caption>
                    <thead>
                      <tr>
                        <th scope="col">#</th>
                        <th scope="col">{t('Standings')}</th>
                        <th scope="col">{t('Web')}</th>
                        <th scope="col">LINE</th>
                        <th scope="col">{t('Total')}</th>
                        <th scope="col">
                          {t(
                            selectedCategory.gapState === 'leading'
                              ? 'Lead over #2'
                              : 'Gap to #1',
                          )}
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {selectedCategory.leader ? (
                        <tr>
                          <td>1</td>
                          <td>{selectedLeaderName}</td>
                          <td>{formatPercent(selectedCategory.web, locale, 1)}</td>
                          <td>{formatPercent(selectedCategory.line, locale, 1)}</td>
                          <td>{formatPercent(selectedCategory.combined, locale, 2)}</td>
                          <td className="results-standing-gap">
                            {selectedCategory.gapPercent > 0 ? (
                              <>
                                <strong>
                                  {selectedCategory.gapState === 'leading' ? '+' : ''}
                                  {formatPercent(selectedCategory.gapPercent, locale, 2)}
                                </strong>
                                {selectedCategory.gapState === 'trailing' && (
                                  <small>{t('needed')}</small>
                                )}
                              </>
                            ) : (
                              '—'
                            )}
                          </td>
                        </tr>
                      ) : (
                        <tr>
                          <td className="results-no-leader" colSpan={6}>
                            {t('Leader details are not available.')}
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </section>

              <section
                className="results-category-list"
                aria-label={t('Category results')}
              >
                <header>
                  <h2>{t('Tap Category to Inspect')}</h2>
                  <p>{t('50% Web + 50% LINE')}</p>
                </header>
                <div className="results-category-rows">
                  {visibleCategories.map((category) => (
                    <button
                      className={
                        selectedCategory.id === category.id
                          ? 'results-category-row is-selected'
                          : 'results-category-row'
                      }
                      type="button"
                      key={category.id}
                      aria-pressed={selectedCategory.id === category.id}
                      onClick={() => setSelectedCategoryId(category.id)}
                    >
                      <span className="results-rank-badge">#{category.rank || '—'}</span>
                      <span className="results-category-name">{t(category.name)}</span>
                      <span
                        className={
                          category.trend >= 0
                            ? 'results-trend is-up'
                            : 'results-trend is-down'
                        }
                      >
                        {formatTrend(category.trend)}
                      </span>
                      <strong>{formatPercent(category.combined, locale, 1)}</strong>
                    </button>
                  ))}
                </div>
              </section>
            </div>
          </div>
        )}
      </section>
    </main>
  )
}

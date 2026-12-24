import { BarChart3, RefreshCw, Trophy } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import DashboardSidebar from '../components/dashboard/DashboardSidebar'

const RESULTS_URL = '/api/vote-results'

interface VoteCategory {
  id: string
  name: string
  rank: number
  combined: number
  web: number
  line: number
  trend: number
  gapPercent: number
  gapState: 'leading' | 'trailing' | 'unranked'
}

export interface CloseGapRecommendation {
  platform: 'Web' | 'LINE' | 'Both'
  neededPercent: number
}

export function getCloseGapRecommendation(
  webPercent: number,
  linePercent: number,
  gapPercent: number,
  gapState: VoteCategory['gapState'],
): CloseGapRecommendation | null {
  if (gapState !== 'trailing' || gapPercent <= 0) return null

  const neededPercent = gapPercent * 2
  if (Math.abs(webPercent - linePercent) < 0.05) {
    return { platform: 'Both', neededPercent }
  }
  return webPercent < linePercent
    ? { platform: 'Web', neededPercent }
    : { platform: 'LINE', neededPercent }
}

function parsePercent(value: string | undefined): number {
  if (!value) return 0
  const match = value.replace(',', '.').match(/([0-9]+(?:\.[0-9]+)?)/)
  return match ? Number(match[1]) : 0
}

function parseCategory(article: HTMLElement, index: number): VoteCategory | null {
  const heading = article.querySelector('h3')
  if (!heading) return null

  const fullName =
    heading.textContent?.replace(/\s+/g, ' ').trim() || `Category ${index + 1}`
  const nameParts = fullName.split(' • ')
  const name =
    nameParts.length > 1
      ? (nameParts[1] ?? nameParts[0] ?? `Category ${index + 1}`)
      : fullName
  const text = (article.textContent ?? '').replace(/\s+/g, ' ')
  const rankMatch = text.match(/#([1-9][0-9]*)/)
  const trendMatch = text.match(/([+-]\d+(?:\.\d+)?)/)
  const webMatch =
    text.match(/Web Vote(?: \(50%\))?\s*([0-9]+(?:\.[0-9]+)?)/) ??
    text.match(/โหวตเว็บ(?: \(50%\))?\s*([0-9]+(?:\.[0-9]+)?)/)
  const lineMatch =
    text.match(/LINE Vote(?: \(50%\))?\s*([0-9]+(?:\.[0-9]+)?)/) ??
    text.match(/โหวต LINE(?: \(50%\))?\s*([0-9]+(?:\.[0-9]+)?)/)
  const combinedMatch =
    text.match(/Combined Total\s*([0-9]+(?:\.[0-9]+)?)/) ??
    text.match(/คะแนนรวมสุทธิ\s*([0-9]+(?:\.[0-9]+)?)/)
  const leadingMatch =
    text.match(/Leading #\d+ by\s*([0-9]+(?:\.[0-9]+)?)/) ??
    text.match(/นำอันดับ \d+ อยู่\s*([0-9]+(?:\.[0-9]+)?)/)
  const trailingMatch =
    text.match(/Behind #\d+ by\s*([0-9]+(?:\.[0-9]+)?)/) ??
    text.match(/ตามอันดับ \d+ อยู่\s*([0-9]+(?:\.[0-9]+)?)/)
  const rank = rankMatch ? Number(rankMatch[1]) : 0
  const gapPercent = leadingMatch?.[1]
    ? parsePercent(leadingMatch[1])
    : trailingMatch?.[1]
      ? parsePercent(trailingMatch[1])
      : 0

  return {
    id: `CAT_${String(index + 1).padStart(2, '0')}`,
    name,
    rank,
    combined: combinedMatch?.[1] ? parsePercent(combinedMatch[1]) : 0,
    web: webMatch?.[1] ? parsePercent(webMatch[1]) : 0,
    line: lineMatch?.[1] ? parsePercent(lineMatch[1]) : 0,
    trend: trendMatch?.[1]
      ? parsePercent(trendMatch[1]) * ((trendMatch[1] ?? '').startsWith('-') ? -1 : 1)
      : 0,
    gapPercent,
    gapState: rank === 1 ? 'leading' : rank > 1 ? 'trailing' : 'unranked',
  }
}

export default function VoteResultsPage() {
  const [categories, setCategories] = useState<VoteCategory[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [updatedAt, setUpdatedAt] = useState('')

  const loadResults = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const response = await fetch(RESULTS_URL, { cache: 'no-store' })
      if (!response.ok) throw new Error(`Results page returned ${response.status}`)
      const html = await response.text()
      const documentResult = new DOMParser().parseFromString(html, 'text/html')
      const parsed = [...documentResult.querySelectorAll('h3')]
        .map((heading) => heading.closest('article'))
        .filter((article): article is HTMLElement => article !== null)
        .map((article, index) => parseCategory(article, index))
        .filter((category): category is VoteCategory => category !== null)
      if (parsed.length === 0) throw new Error('No live category results were found.')
      setCategories(parsed)

      const updateMatch = (documentResult.body.textContent ?? '').match(
        /(?:Updated|อัปเดตล่าสุด)[^0-9]*(\d{4}-\d{2}-\d{2}[\sT]+\d{2}:\d{2})/,
      )
      setUpdatedAt(updateMatch?.[1] ?? new Date().toLocaleString())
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
    void loadResults()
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

  return (
    <main className="dashboard-shell results-shell">
      <DashboardSidebar />
      <section className="dashboard-main results-main">
        <header className="results-header">
          <div>
            <p>Live TBO Awards</p>
            <h1>Vote Results</h1>
          </div>
          <button type="button" onClick={() => void loadResults()} disabled={loading}>
            <RefreshCw size={15} className={loading ? 'is-spinning' : ''} />
            Refresh
          </button>
        </header>

        {error && (
          <p className="dashboard-data-error" role="alert">
            {error}
          </p>
        )}
        {loading && <p role="status">Loading live results…</p>}

        {!loading && !error && categories.length > 0 && (
          <>
            <section className="results-overview" aria-label="Results overview">
              <article>
                <Trophy size={18} aria-hidden="true" />
                <span>Leading #1</span>
                <strong>
                  {rankOneCount}
                  <small>/ {categories.length}</small>
                </strong>
              </article>
              <article>
                <BarChart3 size={18} aria-hidden="true" />
                <span>Average score</span>
                <strong>{average.toFixed(1)}%</strong>
              </article>
              <article>
                <span className="results-trend-dot" aria-hidden="true" />
                <span>Scores rising</span>
                <strong>{improving}</strong>
              </article>
              <p>
                <span>Live snapshot</span>
                <strong>{updatedAt}</strong>
              </p>
            </section>

            <section className="results-category-grid" aria-label="Category results">
              {categories.map((category) => (
                <article className="results-category-card" key={category.id}>
                  <header>
                    <div>
                      <span>#{category.rank}</span>
                      <span
                        className={
                          category.trend >= 0
                            ? 'results-trend is-up'
                            : 'results-trend is-down'
                        }
                      >
                        {category.trend >= 0 ? '+' : ''}
                        {category.trend.toFixed(2)}
                      </span>
                    </div>
                    <h2>{category.name}</h2>
                  </header>

                  <div className="results-score">
                    <strong>{category.combined.toFixed(1)}%</strong>
                    <span>Combined</span>
                  </div>

                  <div className="results-splits">
                    <div>
                      <span>Web</span>
                      <strong>{category.web.toFixed(1)}%</strong>
                    </div>
                    <div>
                      <span>LINE</span>
                      <strong>{category.line.toFixed(1)}%</strong>
                    </div>
                  </div>
                  <div className="results-bar" aria-hidden="true">
                    <span style={{ width: `${Math.min(100, category.combined)}%` }} />
                  </div>
                  <div
                    className={
                      category.gapState === 'leading'
                        ? 'results-gap is-leading'
                        : category.gapState === 'trailing'
                          ? 'results-gap is-trailing'
                          : 'results-gap'
                    }
                  >
                    {category.gapState === 'leading' && (
                      <>
                        <span>Lead over #2</span>
                        <strong>+{category.gapPercent.toFixed(2)}%</strong>
                      </>
                    )}
                    {category.gapState === 'trailing' && (
                      <>
                        <span>Gap to #1</span>
                        <strong>{category.gapPercent.toFixed(2)}% needed</strong>
                      </>
                    )}
                    {category.gapState === 'unranked' && (
                      <>
                        <span>Rank status</span>
                        <strong>Waiting</strong>
                      </>
                    )}
                  </div>
                  {category.gapState === 'trailing' &&
                    (() => {
                      const recommendation = getCloseGapRecommendation(
                        category.web,
                        category.line,
                        category.gapPercent,
                        category.gapState,
                      )
                      if (!recommendation) return null
                      return (
                        <div className="results-recommendation">
                          <span>Best vote focus</span>
                          <strong>
                            {recommendation.platform}
                            {recommendation.platform === 'Both'
                              ? ` • +${recommendation.neededPercent.toFixed(2)}% on either split`
                              : ` • +${recommendation.neededPercent.toFixed(2)}% needed`}
                          </strong>
                        </div>
                      )
                    })()}
                </article>
              ))}
            </section>
          </>
        )}
      </section>
    </main>
  )
}

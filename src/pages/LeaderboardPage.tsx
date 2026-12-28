import {
  BarChart3,
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Crown,
  Star,
  UserRound,
  UserPlus,
} from 'lucide-react'
import type { CSSProperties } from 'react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import DashboardSidebar from '../components/dashboard/DashboardSidebar'
import {
  listLeaderboardSubmissionBaselines,
  listLeaderboardVoteBaselines,
  listLeaderboardSubmissions,
  listLeaderboardVoteActivity,
  subscribeToLeaderboardChanges,
} from '../services/leaderboard'
import type {
  LeaderboardRealtimeStatus,
  LeaderboardSubmission,
  LeaderboardSubmissionBaseline,
  LeaderboardVoteActivity,
  LeaderboardVoteBaseline,
} from '../services/leaderboard'
import {
  aggregateLeaderboard,
  getLeaderboardDateRange,
  getLeaderboardMetricValue,
  type LeaderboardMetric,
  type LeaderboardPeriod,
} from '../utils/leaderboard'
import { useLanguage } from '../contexts/LanguageContext'

const periods: LeaderboardPeriod[] = ['This Month', 'This Week', 'All Time']

const metrics: {
  key: LeaderboardMetric
  label: string
  mobileLabel: string
}[] = [
  { key: 'total', label: 'Overall', mobileLabel: 'Overall' },
  { key: 'tbo', label: 'TBO Votes', mobileLabel: 'TBO Votes' },
  { key: 'line', label: 'LINE Votes', mobileLabel: 'LINE Votes' },
  { key: 'submitted', label: 'Accounts Submitted', mobileLabel: 'Accounts Submitted' },
]

const tableColumnsByMetric: Record<
  LeaderboardMetric,
  { key: LeaderboardMetric; label: string }[]
> = {
  total: [
    { key: 'total', label: 'Total Votes' },
    { key: 'submitted', label: 'Accounts Submitted' },
    { key: 'tbo', label: 'TBO Votes' },
    { key: 'line', label: 'LINE Votes' },
  ],
  tbo: [
    { key: 'tbo', label: 'TBO Votes' },
    { key: 'line', label: 'LINE Votes' },
    { key: 'submitted', label: 'Accounts Submitted' },
  ],
  line: [
    { key: 'line', label: 'LINE Votes' },
    { key: 'tbo', label: 'TBO Votes' },
    { key: 'submitted', label: 'Accounts Submitted' },
  ],
  submitted: [
    { key: 'submitted', label: 'Accounts Submitted' },
    { key: 'tbo', label: 'TBO Votes' },
    { key: 'line', label: 'LINE Votes' },
  ],
}

const formatNumber = (value: number, locale: string) =>
  new Intl.NumberFormat(locale).format(value)
const formatMetricUnit = (
  metric: LeaderboardMetric,
  value: number,
  t: (message: string) => string,
) => {
  if (metric === 'submitted') {
    return t(value === 1 ? 'account submitted' : 'accounts submitted')
  }
  return t(value === 1 ? 'vote' : 'votes')
}

export default function LeaderboardPage() {
  const { language, t } = useLanguage()
  const [activeMetric, setActiveMetric] = useState<LeaderboardMetric>('total')
  const [period, setPeriod] = useState<LeaderboardPeriod>('This Month')
  const [votes, setVotes] = useState<LeaderboardVoteActivity[]>([])
  const [submissions, setSubmissions] = useState<LeaderboardSubmission[]>([])
  const [voteBaselines, setVoteBaselines] = useState<LeaderboardVoteBaseline[]>([])
  const [submissionBaselines, setSubmissionBaselines] = useState<
    LeaderboardSubmissionBaseline[]
  >([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [realtimeError, setRealtimeError] = useState('')
  const mountedRef = useRef(false)
  const activityRequestIdRef = useRef(0)
  const voteBaselineRequestIdRef = useRef(0)
  const submissionBaselineRequestIdRef = useRef(0)
  const periodRef = useRef(period)

  const refreshActivity = useCallback(async (selectedPeriod: LeaderboardPeriod) => {
    const requestId = ++activityRequestIdRef.current
    try {
      const dateRange = getLeaderboardDateRange(selectedPeriod)
      const [voteResult, submissionResult] = await Promise.all([
        listLeaderboardVoteActivity(dateRange),
        listLeaderboardSubmissions(dateRange),
      ])
      if (mountedRef.current && requestId === activityRequestIdRef.current) {
        setVotes(voteResult)
        setSubmissions(submissionResult)
        setError('')
      }
    } catch (loadError: unknown) {
      if (mountedRef.current && requestId === activityRequestIdRef.current) {
        setError(
          loadError instanceof Error
            ? loadError.message
            : 'Unable to load leaderboard data.',
        )
      }
    }
  }, [])

  const refreshVoteBaselines = useCallback(async () => {
    const requestId = ++voteBaselineRequestIdRef.current
    try {
      const result = await listLeaderboardVoteBaselines()
      if (mountedRef.current && requestId === voteBaselineRequestIdRef.current) {
        setVoteBaselines(result)
        setError('')
      }
    } catch (loadError: unknown) {
      if (mountedRef.current && requestId === voteBaselineRequestIdRef.current) {
        setError(
          loadError instanceof Error
            ? loadError.message
            : 'Unable to load leaderboard data.',
        )
      }
    }
  }, [])

  const refreshSubmissionBaselines = useCallback(async () => {
    const requestId = ++submissionBaselineRequestIdRef.current
    try {
      const result = await listLeaderboardSubmissionBaselines()
      if (mountedRef.current && requestId === submissionBaselineRequestIdRef.current) {
        setSubmissionBaselines(result)
        setError('')
      }
    } catch (loadError: unknown) {
      if (mountedRef.current && requestId === submissionBaselineRequestIdRef.current) {
        setError(
          loadError instanceof Error
            ? loadError.message
            : 'Unable to load leaderboard data.',
        )
      }
    }
  }, [])

  useEffect(() => {
    mountedRef.current = true
    void Promise.all([
      refreshActivity(periodRef.current),
      refreshVoteBaselines(),
      refreshSubmissionBaselines(),
    ]).finally(() => {
      if (mountedRef.current) setLoading(false)
    })
    const unsubscribe = subscribeToLeaderboardChanges(
      (changedTables) => {
        if (
          changedTables.includes('voting_account_vote_history') ||
          changedTables.includes('voting_account_submission_history')
        ) {
          void refreshActivity(periodRef.current)
        }
        if (changedTables.includes('leaderboard_vote_baselines')) {
          void refreshVoteBaselines()
        }
        if (changedTables.includes('leaderboard_submission_baselines')) {
          void refreshSubmissionBaselines()
        }
      },
      (status: LeaderboardRealtimeStatus, connectionError) => {
        if (!mountedRef.current) return
        setRealtimeError(
          status === 'disconnected'
            ? (connectionError?.message ?? 'Connection failed.')
            : '',
        )
        if (status === 'reconnected') {
          void Promise.all([
            refreshActivity(periodRef.current),
            refreshVoteBaselines(),
            refreshSubmissionBaselines(),
          ])
        }
      },
    )
    return () => {
      mountedRef.current = false
      activityRequestIdRef.current += 1
      voteBaselineRequestIdRef.current += 1
      submissionBaselineRequestIdRef.current += 1
      unsubscribe()
    }
  }, [refreshActivity, refreshSubmissionBaselines, refreshVoteBaselines])

  const rankedMembers = useMemo(
    () =>
      aggregateLeaderboard(
        votes,
        submissions,
        period,
        voteBaselines,
        new Date(),
        submissionBaselines,
      ).sort(
        (left, right) =>
          getLeaderboardMetricValue(right, activeMetric) -
            getLeaderboardMetricValue(left, activeMetric) ||
          left.name.localeCompare(right.name, language),
      ),
    [
      votes,
      submissions,
      voteBaselines,
      submissionBaselines,
      period,
      activeMetric,
      language,
    ],
  )

  const podium = [
    { member: rankedMembers[1], rank: 2, placement: 'second' },
    { member: rankedMembers[0], rank: 1, placement: 'first' },
    { member: rankedMembers[2], rank: 3, placement: 'third' },
  ]
  const metricLabel = t(
    metrics.find(({ key }) => key === activeMetric)?.label ?? 'Overall',
  )
  const locale =
    language === 'th'
      ? 'th-TH'
      : language === 'vi'
        ? 'vi-VN'
        : language === 'zh'
          ? 'zh-CN'
          : 'en-PH'
  const activeColumns = tableColumnsByMetric[activeMetric]
  const confettiColors = ['#e88bb8', '#f2b34e', '#b2b4e4', '#f0a18d', '#fff0f7']

  return (
    <main className="dashboard-shell leaderboard-shell">
      <DashboardSidebar />
      <div className="leaderboard-confetti" aria-hidden="true">
        {Array.from({ length: 28 }, (_, index) => {
          const left = (index * 47 + ((index * index * 13) % 41)) % 100
          const swayA = ((index * 17) % 51) - 25
          const swayB = ((index * 29) % 61) - 30
          const swayC = ((index * 19) % 47) - 23
          const spin = 540 + ((index * 265) % 1080)
          const width = 5 + (index % 7)
          const height = 7 + ((index * 3) % 9)

          return (
            <span
              key={index}
              style={
                {
                  left: `${left}%`,
                  width: `${width}px`,
                  height: `${height}px`,
                  borderRadius: index % 5 === 0 ? '50%' : '2px',
                  backgroundColor: confettiColors[index % confettiColors.length],
                  animationDelay: `${-((index * 1371) % 14000)}ms`,
                  animationDuration: `${11000 + ((index * 911) % 5200)}ms`,
                  '--confetti-sway-a': `${swayA}px`,
                  '--confetti-sway-b': `${swayB}px`,
                  '--confetti-sway-c': `${swayC}px`,
                  '--confetti-spin': `${spin}deg`,
                } as CSSProperties
              }
            />
          )
        })}
      </div>

      <section className="dashboard-main leaderboard-main">
        <section className="leaderboard-content" aria-label={t('Leaderboard rankings')}>
          {realtimeError && (
            <p className="dashboard-data-error" role="alert">
              {t('Live leaderboard updates are unavailable: {error}', {
                error: t(realtimeError),
              })}
            </p>
          )}
          {loading && <p role="status">{t('Loading leaderboard…')}</p>}
          {error && (
            <p className="dashboard-data-error" role="alert">
              {t(error)}
            </p>
          )}
          {!loading && !error && rankedMembers.length === 0 && (
            <p className="leaderboard-empty-state">
              {t('No votes or account submissions are available for this period yet.')}
            </p>
          )}

          {!loading && !error && rankedMembers.length > 0 && (
            <>
              <div className="leaderboard-podium" aria-label={t('Top three members')}>
                {podium.map(({ member, rank, placement }) => {
                  if (!member) return null
                  const score = getLeaderboardMetricValue(member, activeMetric)
                  const unit = formatMetricUnit(activeMetric, score, t)
                  return (
                    <article
                      className={`podium-member podium-member--${placement}`}
                      key={member.id}
                      aria-label={t('Rank {rank}: {name}, {score} {unit}', {
                        rank,
                        name: member.name,
                        score: formatNumber(score, locale),
                        unit,
                      })}
                    >
                      <Crown
                        className="podium-crown"
                        size={rank === 1 ? 32 : 25}
                        fill="currentColor"
                        aria-hidden="true"
                      />
                      <span className="podium-avatar" aria-hidden="true">
                        <UserRound size={38} />
                      </span>
                      <div className="podium-base">
                        <span className="podium-rank">{rank}</span>
                        <strong>{member.name}</strong>
                        <span className="podium-score">
                          <Star size={13} fill="currentColor" aria-hidden="true" />
                          {formatNumber(score, locale)} {unit}
                        </span>
                      </div>
                    </article>
                  )
                })}
              </div>

              <section
                className="leaderboard-table-panel"
                aria-label={t('Member leaderboard rankings')}
              >
                <div className="leaderboard-toolbar">
                  <div className="leaderboard-metrics" aria-label={t('Ranking metric')}>
                    {metrics.map(({ key, label, mobileLabel }) => (
                      <button
                        className={activeMetric === key ? 'is-active' : ''}
                        type="button"
                        key={key}
                        aria-label={t(label)}
                        aria-pressed={activeMetric === key}
                        onClick={() => setActiveMetric(key)}
                      >
                        {key === 'total' && <BarChart3 size={13} aria-hidden="true" />}
                        {key === 'tbo' && (
                          <span className="metric-globe" aria-hidden="true" />
                        )}
                        {key === 'line' && (
                          <span className="metric-line" aria-hidden="true">
                            L
                          </span>
                        )}
                        {key === 'submitted' && <UserPlus size={13} aria-hidden="true" />}
                        <span className="leaderboard-metric-label--desktop">
                          {t(label)}
                        </span>
                        <span className="leaderboard-metric-label--mobile">
                          {t(mobileLabel)}
                        </span>
                      </button>
                    ))}
                  </div>

                  <label className="leaderboard-period">
                    <CalendarDays size={13} aria-hidden="true" />
                    <span className="sr-only">{t('Ranking time period')}</span>
                    <select
                      value={period}
                      onChange={(event) => {
                        const nextPeriod = periods.find(
                          (option) => option === event.target.value,
                        )
                        if (nextPeriod && nextPeriod !== periodRef.current) {
                          periodRef.current = nextPeriod
                          setPeriod(nextPeriod)
                          setLoading(true)
                          void refreshActivity(nextPeriod).finally(() => {
                            if (mountedRef.current) setLoading(false)
                          })
                        }
                      }}
                    >
                      {periods.map((option) => (
                        <option key={option} value={option}>
                          {t(option)}
                        </option>
                      ))}
                    </select>
                    <ChevronDown size={13} aria-hidden="true" />
                  </label>
                </div>

                <div className="leaderboard-table-wrap">
                  <table className="leaderboard-table">
                    <caption className="sr-only">
                      {t('Member rankings for {period} by {metric}', {
                        period: t(period),
                        metric: metricLabel,
                      })}
                    </caption>
                    <thead>
                      <tr>
                        <th scope="col">{t('Rank')}</th>
                        <th scope="col">{t('Member Name')}</th>
                        {activeColumns.map(({ key, label }) => (
                          <th scope="col" key={key}>
                            {t(label)}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {rankedMembers.map((member, index) => (
                        <tr key={member.id}>
                          <td>
                            {index < 3 ? (
                              <span
                                className={`leaderboard-medal leaderboard-medal--${index + 1}`}
                              >
                                {index + 1}
                              </span>
                            ) : (
                              index + 1
                            )}
                          </td>
                          <td className="leaderboard-member-cell">
                            <span className="leaderboard-row-avatar" aria-hidden="true">
                              <UserRound size={15} />
                            </span>
                            <span className="leaderboard-member-name">{member.name}</span>
                          </td>
                          {activeColumns.map(({ key }) => (
                            <td
                              className={
                                key === 'total' ? 'leaderboard-total' : undefined
                              }
                              key={key}
                            >
                              {formatNumber(
                                getLeaderboardMetricValue(member, key),
                                locale,
                              )}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <ol
                    className="leaderboard-mobile-list"
                    aria-label={t('Leaderboard rankings by {metric}', {
                      metric: metricLabel,
                    })}
                  >
                    {rankedMembers.map((member, index) => {
                      const metricValue = getLeaderboardMetricValue(member, activeMetric)
                      return (
                        <li className="leaderboard-mobile-row" key={member.id}>
                          <span
                            className="leaderboard-mobile-rank"
                            aria-label={t('Rank {rank}', { rank: index + 1 })}
                          >
                            {index < 3 ? (
                              <span
                                className={`leaderboard-medal leaderboard-medal--${index + 1}`}
                              >
                                {index + 1}
                              </span>
                            ) : (
                              index + 1
                            )}
                          </span>
                          <span className="leaderboard-row-avatar" aria-hidden="true">
                            <UserRound size={15} />
                          </span>
                          <div className="leaderboard-mobile-member">
                            <span className="leaderboard-mobile-name">{member.name}</span>
                            <p className="leaderboard-mobile-stats">
                              <span>TBO {formatNumber(member.tbo, locale)}</span>
                              <span aria-hidden="true">·</span>
                              <span>LINE {formatNumber(member.line, locale)}</span>
                              <span aria-hidden="true">·</span>
                              <span
                                aria-label={t('Accounts Submitted {count}', {
                                  count: formatNumber(member.submitted, locale),
                                })}
                              >
                                {t('Accounts Submitted')}{' '}
                                {formatNumber(member.submitted, locale)}
                              </span>
                            </p>
                          </div>
                          <span
                            className="leaderboard-mobile-total"
                            aria-label={t('{score} {unit}', {
                              score: formatNumber(metricValue, locale),
                              unit: formatMetricUnit(activeMetric, metricValue, t),
                            })}
                          >
                            {formatNumber(metricValue, locale)}
                          </span>
                        </li>
                      )
                    })}
                  </ol>
                </div>

                <footer className="leaderboard-footer">
                  <p>
                    {t('Showing 1–{end} of {count} entries', {
                      end: rankedMembers.length,
                      count: rankedMembers.length,
                    })}
                  </p>
                  <nav aria-label={t('Leaderboard pagination')}>
                    <button
                      type="button"
                      aria-label={t('Previous leaderboard page')}
                      disabled
                    >
                      <ChevronLeft size={14} />
                    </button>
                    <span aria-current="page">1</span>
                    <button
                      type="button"
                      aria-label={t('Next leaderboard page')}
                      disabled
                    >
                      <ChevronRight size={14} />
                    </button>
                  </nav>
                </footer>
              </section>
            </>
          )}
        </section>
      </section>
    </main>
  )
}

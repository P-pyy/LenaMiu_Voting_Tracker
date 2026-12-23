import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import AccountVoteList from '../components/dashboard/AccountVoteList'
import DashboardSidebar from '../components/dashboard/DashboardSidebar'
import { getAllTimeTboLeaderboardVotes } from '../services/leaderboard'
import {
  getActiveLineAccountTotal,
  getDailyVotingAccountActivity,
  listVotingAccounts,
  markVoteCompleted,
  scheduleDailyLineVoteRefresh,
  scheduleDailyVotingActivityRefresh,
  subscribeToVotingAccountChanges,
} from '../services/votingAccounts'
import type { DailyVotingAccountActivity } from '../services/votingAccounts'
import type { VotingAccount } from '../types/dashboard'
import { copyTextToClipboard } from '../utils/clipboard'

const emptyDailyActivity: DailyVotingAccountActivity = {
  tboAddedToday: 0,
  tboUsedToday: 0,
  lineAddedToday: 0,
  lineUsedToday: 0,
}

export default function DashboardPage() {
  const [rowsPerPage, setRowsPerPage] = useState(10)
  const [page, setPage] = useState(1)
  const [accounts, setAccounts] = useState<VotingAccount[]>([])
  const [dailyActivity, setDailyActivity] =
    useState<DailyVotingAccountActivity>(emptyDailyActivity)
  const [tboVoteTotal, setTboVoteTotal] = useState(0)
  const [lineAccountTotal, setLineAccountTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [actionError, setActionError] = useState('')
  const [realtimeError, setRealtimeError] = useState('')
  const mountedRef = useRef(false)
  const requestIdRef = useRef(0)

  const refreshAccounts = useCallback(async () => {
    const requestId = ++requestIdRef.current
    setLoadError('')
    try {
      const [result, activity, voteTotal, lineTotal] = await Promise.all([
        listVotingAccounts(),
        getDailyVotingAccountActivity(),
        getAllTimeTboLeaderboardVotes(),
        getActiveLineAccountTotal(),
      ])
      if (mountedRef.current && requestId === requestIdRef.current) {
        setAccounts(result)
        setDailyActivity(activity)
        setTboVoteTotal(voteTotal)
        setLineAccountTotal(lineTotal)
      }
    } catch (loadFailure: unknown) {
      if (mountedRef.current && requestId === requestIdRef.current) {
        setLoadError(
          loadFailure instanceof Error
            ? loadFailure.message
            : 'Unable to load voting accounts.',
        )
      }
    } finally {
      if (mountedRef.current && requestId === requestIdRef.current) {
        setLoading(false)
      }
    }
  }, [])

  useEffect(() => {
    mountedRef.current = true
    const initialRequestId = ++requestIdRef.current
    void Promise.all([
      listVotingAccounts(),
      getDailyVotingAccountActivity(),
      getAllTimeTboLeaderboardVotes(),
      getActiveLineAccountTotal(),
    ])
      .then(([result, activity, voteTotal, lineTotal]) => {
        if (mountedRef.current && initialRequestId === requestIdRef.current) {
          setAccounts(result)
          setDailyActivity(activity)
          setTboVoteTotal(voteTotal)
          setLineAccountTotal(lineTotal)
        }
      })
      .catch((loadFailure: unknown) => {
        if (!mountedRef.current || initialRequestId !== requestIdRef.current) return
        setLoadError(
          loadFailure instanceof Error
            ? loadFailure.message
            : 'Unable to load voting accounts.',
        )
      })
      .finally(() => {
        if (mountedRef.current && initialRequestId === requestIdRef.current) {
          setLoading(false)
        }
      })

    const unsubscribe = subscribeToVotingAccountChanges(
      () => void refreshAccounts(),
      (status, error) => {
        if (!mountedRef.current) return
        setRealtimeError(
          status === 'disconnected' ? (error?.message ?? 'Connection failed.') : '',
        )
        if (status === 'connected') void refreshAccounts()
      },
    )
    const stopDailyRefresh = scheduleDailyLineVoteRefresh(() => {
      void refreshAccounts()
    })
    const stopActivityRefresh = scheduleDailyVotingActivityRefresh(() => {
      void refreshAccounts()
    })

    return () => {
      mountedRef.current = false
      unsubscribe()
      stopDailyRefresh()
      stopActivityRefresh()
    }
  }, [refreshAccounts])

  const tboAccounts = accounts.filter(
    (account) => account.platform === 'tbo' && !account.vote_completed,
  )
  const lineAccounts = accounts.filter(
    (account) => account.platform === 'line' && !account.vote_completed,
  )
  const maxPlatformRows = Math.max(tboAccounts.length, lineAccounts.length)
  const totalPages = Math.max(1, Math.ceil(maxPlatformRows / rowsPerPage))
  const safePage = Math.min(page, totalPages)
  const pageStart = (safePage - 1) * rowsPerPage
  const tboVisible = tboAccounts.slice(pageStart, pageStart + rowsPerPage)
  const lineVisible = lineAccounts.slice(pageStart, pageStart + rowsPerPage)

  const markVoted = async (id: string) => {
    const account = accounts.find((entry) => entry.id === id)
    if (!account || account.vote_completed) return

    setActionError('')
    if (account.platform === 'tbo') {
      setAccounts((current) => current.filter((entry) => entry.id !== id))
      setTboVoteTotal((current) => current + 1)
    } else {
      setAccounts((current) =>
        current.map((entry) =>
          entry.id === id ? { ...entry, vote_completed: true } : entry,
        ),
      )
    }

    try {
      await markVoteCompleted(id)
      await refreshAccounts()
    } catch (voteFailure: unknown) {
      await refreshAccounts()
      setActionError(
        voteFailure instanceof Error
          ? voteFailure.message
          : 'Unable to update vote status.',
      )
    }
  }

  const copyEmail = async (email: string): Promise<boolean> => {
    setActionError('')
    try {
      await copyTextToClipboard(email)
      return true
    } catch (copyFailure: unknown) {
      setActionError(
        copyFailure instanceof Error
          ? copyFailure.message
          : 'Unable to copy the email address.',
      )
      return false
    }
  }

  return (
    <main className="dashboard-shell">
      <DashboardSidebar />

      <section className="dashboard-main">
        <section className="platform-summary-grid" aria-label="Daily voting activity">
          <article
            className="platform-summary platform-summary--tbo"
            aria-labelledby="tbo-summary-title"
          >
            <header className="platform-summary-heading">
              <span className="platform-summary-icon">
                <img src="/images/mascots/tbo_logo.jpg" alt="" />
              </span>
              <h2 id="tbo-summary-title">Thailand Box Office (Website)</h2>
            </header>
            <dl className="platform-summary-stats">
              <div>
                <dt>Added Today</dt>
                <dd>{dailyActivity.tboAddedToday}</dd>
              </div>
              <div>
                <dt>Used Today</dt>
                <dd>{dailyActivity.tboUsedToday}</dd>
              </div>
              <div>
                <dt>Total</dt>
                <dd>{tboVoteTotal}</dd>
              </div>
            </dl>
          </article>

          <article
            className="platform-summary platform-summary--line"
            aria-labelledby="line-summary-title"
          >
            <header className="platform-summary-heading">
              <span className="platform-summary-icon">
                <img src="/images/mascots/line_logo.jpg" alt="" />
              </span>
              <h2 id="line-summary-title">LINE (Daily Voting)</h2>
            </header>
            <dl className="platform-summary-stats">
              <div>
                <dt>Added Today</dt>
                <dd>{dailyActivity.lineAddedToday}</dd>
              </div>
              <div>
                <dt>Used Today</dt>
                <dd>{dailyActivity.lineUsedToday}</dd>
              </div>
              <div>
                <dt>Total</dt>
                <dd>{lineAccountTotal}</dd>
              </div>
            </dl>
          </article>
        </section>

        <section className="account-panel">
          <div className="account-content">
            {realtimeError && (
              <p className="dashboard-data-error" role="alert">
                Live updates unavailable: {realtimeError}
              </p>
            )}

            {(loadError || actionError) && (
              <p className="dashboard-data-error" role="alert">
                {actionError || loadError}
              </p>
            )}
            {loading && <p role="status">Loading voting accounts…</p>}

            {!loading && !loadError && (
              <div className="account-lists">
                <AccountVoteList
                  title="TBO Gmail"
                  platform="tbo"
                  accounts={tboVisible}
                  onCopyEmail={copyEmail}
                  onMarkVoted={(id) => void markVoted(id)}
                />
                <AccountVoteList
                  title="LINE Gmail"
                  platform="line"
                  accounts={lineVisible}
                  onCopyEmail={copyEmail}
                  onMarkVoted={(id) => void markVoted(id)}
                />
              </div>
            )}
          </div>

          <footer className="table-footer">
            <p>
              Showing {Math.min(maxPlatformRows, pageStart + 1)}–
              {Math.min(pageStart + rowsPerPage, maxPlatformRows)} of {maxPlatformRows}{' '}
              records
            </p>
            <label>
              Rows:
              <select
                value={rowsPerPage}
                onChange={(event) => {
                  setRowsPerPage(Number(event.target.value))
                  setPage(1)
                }}
              >
                <option value={10}>10</option>
                <option value={20}>20</option>
                <option value={35}>35</option>
              </select>
            </label>
            <nav className="pagination" aria-label="Pagination">
              <button
                type="button"
                aria-label="Previous page"
                disabled={safePage === 1}
                onClick={() => setPage((value) => Math.max(1, value - 1))}
              >
                <ChevronLeft size={16} />
              </button>
              {Array.from({ length: totalPages }, (_, index) => index + 1)
                .slice(0, 5)
                .map((number) => (
                  <button
                    key={number}
                    type="button"
                    className={number === safePage ? 'is-active' : ''}
                    aria-current={number === safePage ? 'page' : undefined}
                    onClick={() => setPage(number)}
                  >
                    {number}
                  </button>
                ))}
              <button
                type="button"
                aria-label="Next page"
                disabled={safePage === totalPages}
                onClick={() => setPage((value) => Math.min(totalPages, value + 1))}
              >
                <ChevronRight size={16} />
              </button>
            </nav>
          </footer>
        </section>
      </section>
    </main>
  )
}

import {
  BarChart3,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock3,
  FileText,
  Globe,
  LogOut,
  Mail,
  Pencil,
  Search,
  Send,
  ShieldCheck,
  Star,
  Users,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import DashboardSidebar from '../components/dashboard/DashboardSidebar'
import AccountActivityHistory from '../components/admin/AccountActivityHistory'
import PendingAccountSubmissions from '../components/admin/PendingAccountSubmissions'
import PendingMemberApprovals from '../components/admin/PendingMemberApprovals'
import ApprovedVoterAccounts from '../components/admin/ApprovedVoterAccounts'
import { listLeaderboardSubmissions, listLeaderboardVotes } from '../services/leaderboard'
import type { LeaderboardSubmission, LeaderboardVote } from '../services/leaderboard'
import {
  getVotingAccountTotals,
  listVotingAccounts,
  scheduleDailyLineVoteRefresh,
  setAccountReviewStatus,
  subscribeToVotingAccountChanges,
  submitVotingAccounts,
  type VotingAccountRealtimeStatus,
} from '../services/votingAccounts'
import type {
  AccountPlatform,
  AccountReviewStatus,
  VotingAccount,
  VotingAccountTotals,
} from '../types/dashboard'
import { isEmailAddress, parseBulkEmailAddresses } from '../utils/emailAddresses'

type FormMode = 'individual' | 'bulk'
type StatusFilter = 'all' | AccountReviewStatus

const statusLabel = (status: StatusFilter) =>
  status === 'all' ? 'All' : status.slice(0, 1).toUpperCase() + status.slice(1)

export default function AdminPage() {
  const navigate = useNavigate()
  const [accounts, setAccounts] = useState<VotingAccount[]>([])
  const [accountTotals, setAccountTotals] = useState<VotingAccountTotals>({
    total_accounts: 0,
    tbo_votes_completed: 0,
    tbo_accounts_submitted: 0,
    line_accounts_submitted: 0,
  })
  const [voteHistory, setVoteHistory] = useState<LeaderboardVote[]>([])
  const [submissionHistory, setSubmissionHistory] = useState<LeaderboardSubmission[]>([])
  const [historyLoading, setHistoryLoading] = useState(true)
  const [historyError, setHistoryError] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')
  const [formMode, setFormMode] = useState<FormMode>('individual')
  const [platform, setPlatform] = useState<AccountPlatform>('line')
  const [email, setEmail] = useState('')
  const [bulkEmails, setBulkEmails] = useState('')
  const [notes, setNotes] = useState('')
  const [formError, setFormError] = useState('')
  const [formMessage, setFormMessage] = useState('')
  const [realtimeStatus, setRealtimeStatus] =
    useState<VotingAccountRealtimeStatus>('disconnected')
  const [realtimeError, setRealtimeError] = useState('')
  const [selectedAccountId, setSelectedAccountId] = useState<string | null>(null)
  const [page, setPage] = useState(1)
  const mountedRef = useRef(false)
  const requestIdRef = useRef(0)
  const historyRequestIdRef = useRef(0)

  const refreshAccounts = useCallback(async () => {
    const requestId = ++requestIdRef.current
    try {
      const [result, totals] = await Promise.all([
        listVotingAccounts(),
        getVotingAccountTotals(),
      ])
      if (mountedRef.current && requestId === requestIdRef.current) {
        setAccounts(result)
        setAccountTotals(totals)
        setFormError('')
      }
    } catch (loadFailure: unknown) {
      if (mountedRef.current && requestId === requestIdRef.current) {
        setFormError(
          loadFailure instanceof Error
            ? loadFailure.message
            : 'Unable to load voting account records.',
        )
      }
    } finally {
      if (mountedRef.current && requestId === requestIdRef.current) {
        setLoading(false)
      }
    }
  }, [])

  const refreshHistory = useCallback(async () => {
    const requestId = ++historyRequestIdRef.current
    try {
      const [votes, submissions] = await Promise.all([
        listLeaderboardVotes(),
        listLeaderboardSubmissions(),
      ])
      if (mountedRef.current && requestId === historyRequestIdRef.current) {
        setVoteHistory(votes)
        setSubmissionHistory(submissions)
        setHistoryError('')
      }
    } catch (loadFailure: unknown) {
      if (mountedRef.current && requestId === historyRequestIdRef.current) {
        setHistoryError(
          loadFailure instanceof Error
            ? loadFailure.message
            : 'Unable to load account activity history.',
        )
      }
    } finally {
      if (mountedRef.current && requestId === historyRequestIdRef.current) {
        setHistoryLoading(false)
      }
    }
  }, [])

  useEffect(() => {
    mountedRef.current = true
    const initialRequestId = ++requestIdRef.current
    void Promise.all([listVotingAccounts(), getVotingAccountTotals()])
      .then(([result, totals]) => {
        if (mountedRef.current && initialRequestId === requestIdRef.current) {
          setAccounts(result)
          setAccountTotals(totals)
          setFormError('')
        }
      })
      .catch((loadFailure: unknown) => {
        if (!mountedRef.current || initialRequestId !== requestIdRef.current) return
        setFormError(
          loadFailure instanceof Error
            ? loadFailure.message
            : 'Unable to load voting account records.',
        )
      })
      .finally(() => {
        if (mountedRef.current && initialRequestId === requestIdRef.current) {
          setLoading(false)
        }
      })

    const initialHistoryRequestId = ++historyRequestIdRef.current
    void Promise.all([listLeaderboardVotes(), listLeaderboardSubmissions()])
      .then(([votes, submissions]) => {
        if (
          !mountedRef.current ||
          initialHistoryRequestId !== historyRequestIdRef.current
        )
          return
        setVoteHistory(votes)
        setSubmissionHistory(submissions)
        setHistoryError('')
      })
      .catch((loadFailure: unknown) => {
        if (
          !mountedRef.current ||
          initialHistoryRequestId !== historyRequestIdRef.current
        )
          return
        setHistoryError(
          loadFailure instanceof Error
            ? loadFailure.message
            : 'Unable to load account activity history.',
        )
      })
      .finally(() => {
        if (
          mountedRef.current &&
          initialHistoryRequestId === historyRequestIdRef.current
        ) {
          setHistoryLoading(false)
        }
      })

    const unsubscribe = subscribeToVotingAccountChanges(
      () => {
        void refreshAccounts()
        void refreshHistory()
      },
      (status, error) => {
        if (!mountedRef.current) return
        setRealtimeStatus(status)
        setRealtimeError(
          status === 'disconnected' ? (error?.message ?? 'Connection failed.') : '',
        )
        if (status === 'connected') {
          void refreshAccounts()
          void refreshHistory()
        }
      },
    )
    const stopDailyRefresh = scheduleDailyLineVoteRefresh(() => {
      void refreshAccounts()
    })

    return () => {
      mountedRef.current = false
      unsubscribe()
      stopDailyRefresh()
    }
  }, [refreshAccounts, refreshHistory])

  const filteredAccounts = useMemo(() => {
    const query = search.trim().toLowerCase()
    return accounts.filter((account) => {
      const matchesSearch =
        !query ||
        account.email.toLowerCase().includes(query) ||
        account.platform.includes(query)
      const matchesStatus =
        statusFilter === 'all' || account.review_status === statusFilter
      return matchesSearch && matchesStatus
    })
  }, [accounts, search, statusFilter])

  const rowsPerPage = 5
  const totalPages = Math.max(1, Math.ceil(filteredAccounts.length / rowsPerPage))
  const safePage = Math.min(page, totalPages)
  const visibleAccounts = filteredAccounts.slice(
    (safePage - 1) * rowsPerPage,
    safePage * rowsPerPage,
  )
  const completedTbo = accountTotals.tbo_votes_completed
  const completedLine = accounts.filter(
    (account) =>
      account.platform === 'line' &&
      account.review_status === 'active' &&
      account.vote_completed,
  ).length
  const totalEmails = accountTotals.total_accounts
  const remainingVotes = accounts.filter(
    (account) => account.review_status === 'active' && !account.vote_completed,
  ).length

  const submitAccounts = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setFormError('')
    setFormMessage('')

    const submittedEmails =
      formMode === 'individual' ? [email.trim()] : parseBulkEmailAddresses(bulkEmails)

    if (
      submittedEmails.length === 0 ||
      submittedEmails.some((entry) => !isEmailAddress(entry))
    ) {
      setFormError(
        formMode === 'individual'
          ? 'Enter a valid email address.'
          : 'Enter valid email addresses separated by commas, semicolons, spaces, or new lines.',
      )
      return
    }

    const existingEmails = new Set(
      accounts
        .filter((account) => account.platform === platform)
        .map((account) => account.email.toLowerCase()),
    )
    const duplicate = submittedEmails.find((entry) =>
      existingEmails.has(entry.toLowerCase()),
    )
    if (duplicate) {
      setFormError(`${duplicate} is already listed for this platform.`)
      return
    }

    setSaving(true)
    try {
      await submitVotingAccounts(
        submittedEmails.map((entry) => entry.toLowerCase()),
        platform,
        notes.trim(),
      )
      await Promise.all([refreshAccounts(), refreshHistory()])
      setEmail('')
      setBulkEmails('')
      setNotes('')
      setFormMessage(
        `Added ${submittedEmails.length} account${submittedEmails.length === 1 ? '' : 's'}. Approved voters can see them now.`,
      )
      setPage(1)
    } catch (submitFailure: unknown) {
      setFormError(
        submitFailure instanceof Error
          ? submitFailure.message
          : 'Unable to submit voting account records.',
      )
    } finally {
      setSaving(false)
    }
  }

  const updateStatus = async (account: VotingAccount, status: AccountReviewStatus) => {
    setFormError('')
    try {
      await setAccountReviewStatus(account.id, status)
      await refreshAccounts()
    } catch (statusFailure: unknown) {
      setFormError(
        statusFailure instanceof Error
          ? statusFailure.message
          : 'Unable to update account review status.',
      )
    }
  }

  return (
    <main className="dashboard-shell">
      <DashboardSidebar />

      <section className="dashboard-main admin-main">
        <header className="admin-header">
          <div className="admin-brand">
            <span className="admin-brand-icon" aria-hidden="true">
              <Star size={25} fill="currentColor" />
            </span>
            <div>
              <h1>LenaMiu Partylist</h1>
              <p>Together for a brighter tomorrow ♡</p>
            </div>
          </div>
          <div className="admin-header-actions">
            <span className="admin-page-indicator">
              <ShieldCheck size={15} aria-hidden="true" />
              Admin Panel
              <ChevronDown size={14} aria-hidden="true" />
            </span>
            <button
              className="admin-logout-button"
              type="button"
              aria-label="Logout of admin panel"
              onClick={() => navigate('/admin/login', { replace: true })}
            >
              <LogOut size={15} aria-hidden="true" />
              <span>Logout</span>
            </button>
          </div>
        </header>

        <section className="summary-grid admin-summary" aria-label="Voting summary">
          <article className="summary-card">
            <span className="summary-icon">
              <Mail size={21} aria-hidden="true" />
            </span>
            <div>
              <span>Total Email Accounts</span>
              <strong>{totalEmails}</strong>
            </div>
          </article>
          <article className="summary-card">
            <span className="summary-icon">
              <Globe size={21} aria-hidden="true" />
            </span>
            <div>
              <span>TBO Accounts Submitted</span>
              <strong>{accountTotals.tbo_accounts_submitted}</strong>
            </div>
          </article>
          <article className="summary-card">
            <span className="summary-icon">
              <Users size={21} aria-hidden="true" />
            </span>
            <div>
              <span>LINE Accounts Submitted</span>
              <strong>{accountTotals.line_accounts_submitted}</strong>
            </div>
          </article>
          <article className="summary-card">
            <span className="summary-icon">
              <Check size={21} aria-hidden="true" />
            </span>
            <div>
              <span>TBO Votes Completed</span>
              <strong>{completedTbo}</strong>
            </div>
          </article>
          <article className="summary-card">
            <span className="summary-icon">
              <Users size={21} aria-hidden="true" />
            </span>
            <div>
              <span>LINE Votes Completed</span>
              <strong>{completedLine}</strong>
            </div>
          </article>
          <article className="summary-card">
            <span className="summary-icon">
              <BarChart3 size={21} aria-hidden="true" />
            </span>
            <div>
              <span>Remaining Votes</span>
              <strong>{remainingVotes}</strong>
            </div>
          </article>
        </section>

        <PendingMemberApprovals />
        <PendingAccountSubmissions />
        <ApprovedVoterAccounts />

        <section className="admin-form-panel" aria-labelledby="submit-account-title">
          <div className="admin-panel-heading">
            <div>
              <h2 id="submit-account-title">
                <ShieldCheck size={19} aria-hidden="true" />
                Submit Voting Account
              </h2>
              <p>
                Only email addresses and account metadata are stored. Do not enter
                passwords. New accounts are available to approved voters immediately.
              </p>
            </div>
            <div className="admin-mode-switch" aria-label="Submission mode">
              <button
                className={formMode === 'individual' ? 'is-active' : ''}
                type="button"
                aria-pressed={formMode === 'individual'}
                onClick={() => setFormMode('individual')}
              >
                <Users size={14} aria-hidden="true" />
                Individual
              </button>
              <button
                className={formMode === 'bulk' ? 'is-active' : ''}
                type="button"
                aria-pressed={formMode === 'bulk'}
                onClick={() => setFormMode('bulk')}
              >
                <FileText size={14} aria-hidden="true" />
                Bulk Submit
              </button>
            </div>
          </div>

          <form
            className="admin-account-form"
            onSubmit={(event) => void submitAccounts(event)}
          >
            <div className="admin-form-field">
              <label htmlFor="admin-account-input">
                {formMode === 'individual' ? 'Email Address' : 'Email Address List'}{' '}
                <span aria-hidden="true">*</span>
              </label>
              {formMode === 'individual' ? (
                <div className="admin-input-wrap">
                  <Mail size={15} aria-hidden="true" />
                  <input
                    id="admin-account-input"
                    type="email"
                    autoComplete="off"
                    placeholder="account@example.com"
                    value={email}
                    onChange={(event) => {
                      setEmail(event.target.value)
                      setFormError('')
                    }}
                    required
                  />
                </div>
              ) : (
                <>
                  <textarea
                    id="admin-account-input"
                    value={bulkEmails}
                    onChange={(event) => {
                      setBulkEmails(event.target.value)
                      setFormError('')
                    }}
                    placeholder={'account1@example.com\naccount2@example.com'}
                    rows={3}
                    required
                  />
                  <small>
                    Separate addresses with commas, semicolons, spaces, or new lines.
                    Passwords are not accepted.
                  </small>
                </>
              )}
            </div>

            <fieldset className="admin-form-field admin-platform-field">
              <legend>
                Registration Platform <span aria-hidden="true">*</span>
              </legend>
              <div className="admin-platform-options">
                <button
                  className={platform === 'line' ? 'is-selected' : ''}
                  type="button"
                  aria-pressed={platform === 'line'}
                  onClick={() => setPlatform('line')}
                >
                  <img src="/images/mascots/line_logo.jpg" alt="" />
                  LINE
                </button>
                <button
                  className={platform === 'tbo' ? 'is-selected' : ''}
                  type="button"
                  aria-pressed={platform === 'tbo'}
                  onClick={() => setPlatform('tbo')}
                >
                  <Globe size={15} aria-hidden="true" />
                  Thailand Box Office
                </button>
              </div>
            </fieldset>

            <div className="admin-form-field">
              <label htmlFor="admin-account-notes">Optional Notes</label>
              <div className="admin-input-wrap">
                <input
                  id="admin-account-notes"
                  type="text"
                  placeholder="Optional account notes"
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                />
                <Pencil size={14} aria-hidden="true" />
              </div>
            </div>

            <div className="admin-form-feedback" aria-live="polite">
              {formError && (
                <p className="admin-form-error" role="alert">
                  {formError}
                </p>
              )}
              {formMessage && (
                <p className="admin-form-message" role="status">
                  {formMessage}
                </p>
              )}
            </div>

            <button className="admin-submit-button" type="submit" disabled={saving}>
              <Send size={15} aria-hidden="true" />
              {saving ? 'Submitting…' : 'Submit Account'}
            </button>
          </form>
        </section>

        <section className="admin-accounts-panel" aria-labelledby="accounts-title">
          <div className="admin-accounts-heading">
            <div>
              <h2 id="accounts-title">
                <FileText size={18} aria-hidden="true" />
                Voting Accounts
              </h2>
              <p>Manage submitted account metadata and review status</p>
            </div>
            <label className="admin-search">
              <Search size={15} aria-hidden="true" />
              <span className="sr-only">Search accounts</span>
              <input
                type="search"
                value={search}
                placeholder="Search accounts..."
                onChange={(event) => {
                  setSearch(event.target.value)
                  setPage(1)
                }}
              />
            </label>
          </div>

          <div className="admin-status-filters" aria-label="Filter account review status">
            {(['all', 'active', 'pending', 'rejected'] as const).map((status) => (
              <button
                key={status}
                className={statusFilter === status ? 'is-active' : ''}
                type="button"
                aria-pressed={statusFilter === status}
                onClick={() => {
                  setStatusFilter(status)
                  setPage(1)
                }}
              >
                {statusLabel(status)}
              </button>
            ))}
          </div>

          {formError && (
            <p className="admin-form-error" role="alert">
              {formError}
            </p>
          )}
          {realtimeStatus === 'connected' && (
            <p className="realtime-status" role="status">
              Live account updates are on.
            </p>
          )}
          {realtimeError && (
            <p className="admin-form-error" role="alert">
              Live updates are unavailable: {realtimeError}
            </p>
          )}
          {loading && <p role="status">Loading submitted accounts…</p>}

          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th scope="col">Email Address</th>
                  <th scope="col">Platform</th>
                  <th scope="col">Date Submitted</th>
                  <th scope="col">Status</th>
                  <th scope="col">Notes</th>
                  <th scope="col">Actions</th>
                </tr>
              </thead>
              <tbody>
                {!loading &&
                  visibleAccounts.map((account) => (
                    <tr key={account.id}>
                      <td>{account.email}</td>
                      <td>
                        <span className="admin-platform-label">
                          {account.platform === 'line' ? (
                            <img src="/images/mascots/line_logo.jpg" alt="" />
                          ) : (
                            <Globe size={14} aria-hidden="true" />
                          )}
                          {account.platform === 'line' ? 'LINE' : 'Thailand Box Office'}
                        </span>
                      </td>
                      <td>
                        <span className="admin-date">
                          <Clock3 size={12} aria-hidden="true" />
                          {new Intl.DateTimeFormat(undefined, {
                            dateStyle: 'medium',
                            timeStyle: 'short',
                          }).format(new Date(account.created_at))}
                        </span>
                      </td>
                      <td>
                        <span
                          className={`admin-status admin-status--${account.review_status}`}
                        >
                          <span aria-hidden="true" />
                          {statusLabel(account.review_status)}
                        </span>
                      </td>
                      <td>{account.notes || '—'}</td>
                      <td>
                        <button
                          className="admin-view-button"
                          type="button"
                          aria-expanded={selectedAccountId === account.id}
                          onClick={() =>
                            setSelectedAccountId((current) =>
                              current === account.id ? null : account.id,
                            )
                          }
                        >
                          {selectedAccountId === account.id ? 'Hide' : 'Review'}
                        </button>
                      </td>
                    </tr>
                  ))}
                {!loading && visibleAccounts.length === 0 && (
                  <tr>
                    <td className="admin-empty-state" colSpan={6}>
                      No voting accounts match your search.
                    </td>
                  </tr>
                )}
                {visibleAccounts
                  .filter((account) => account.id === selectedAccountId)
                  .map((account) => (
                    <tr key={`${account.id}-details`}>
                      <td colSpan={6}>
                        <div className="admin-account-details">
                          <strong>{account.email}</strong>
                          <span>
                            {account.platform === 'line' ? 'LINE' : 'Thailand Box Office'}{' '}
                            · {account.vote_completed ? 'Vote completed' : 'Not voted'}
                          </span>
                          <label>
                            Review status
                            <select
                              value={account.review_status}
                              onChange={(event) => {
                                const nextStatus = event.target.value
                                if (
                                  nextStatus === 'active' ||
                                  nextStatus === 'pending' ||
                                  nextStatus === 'rejected'
                                ) {
                                  void updateStatus(account, nextStatus)
                                }
                              }}
                            >
                              <option value="pending">Pending</option>
                              <option value="active">Active</option>
                              <option value="rejected">Rejected</option>
                            </select>
                          </label>
                        </div>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>

          <footer className="admin-table-footer">
            <p>
              Showing {visibleAccounts.length ? (safePage - 1) * rowsPerPage + 1 : 0}–
              {Math.min(safePage * rowsPerPage, filteredAccounts.length)} of{' '}
              {filteredAccounts.length} accounts
            </p>
            <nav aria-label="Admin account pagination">
              <button
                type="button"
                aria-label="Previous admin account page"
                disabled={safePage === 1}
                onClick={() => setPage((current) => Math.max(1, current - 1))}
              >
                <ChevronLeft size={14} />
              </button>
              <span aria-current="page">{safePage}</span>
              <button
                type="button"
                aria-label="Next admin account page"
                disabled={safePage === totalPages}
                onClick={() => setPage((current) => Math.min(totalPages, current + 1))}
              >
                <ChevronRight size={14} />
              </button>
            </nav>
          </footer>
        </section>

        <AccountActivityHistory
          votes={voteHistory}
          submissions={submissionHistory}
          loading={historyLoading}
          error={historyError}
        />
      </section>
    </main>
  )
}

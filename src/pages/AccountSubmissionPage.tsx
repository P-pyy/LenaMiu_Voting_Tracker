import { MailPlus, Send, ShieldCheck } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import DashboardSidebar from '../components/dashboard/DashboardSidebar'
import { useAuth } from '../contexts/useAuth'
import {
  accountSubmissionErrorMessage,
  listAccountSubmissionBatches,
  submitAccountRequests,
  subscribeToAccountSubmissionChanges,
} from '../services/accountSubmissions'
import type { AccountPlatform, AccountSubmissionBatch } from '../types/dashboard'
import { isEmailAddress, parseBulkEmailAddresses } from '../utils/emailAddresses'

type SubmissionMode = 'individual' | 'bulk'

const dateTimeFormatter = new Intl.DateTimeFormat('en-PH', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'Asia/Manila',
})

export default function AccountSubmissionPage() {
  const { profile } = useAuth()
  const isAdmin = profile?.role === 'admin'
  const [mode, setMode] = useState<SubmissionMode>('individual')
  const [platform, setPlatform] = useState<AccountPlatform>('line')
  const [email, setEmail] = useState('')
  const [bulkEmails, setBulkEmails] = useState('')
  const [notes, setNotes] = useState('')
  const [batches, setBatches] = useState<AccountSubmissionBatch[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [historyError, setHistoryError] = useState('')
  const [formError, setFormError] = useState('')
  const [message, setMessage] = useState('')
  const [realtimeError, setRealtimeError] = useState('')
  const mountedRef = useRef(false)

  const refreshRequests = useCallback(async () => {
    try {
      const result = await listAccountSubmissionBatches()
      if (mountedRef.current) {
        setBatches(result)
        setHistoryError('')
      }
    } catch (loadFailure: unknown) {
      if (mountedRef.current) {
        setHistoryError(
          accountSubmissionErrorMessage(
            loadFailure,
            'Unable to load the team account submission history.',
          ),
        )
      }
    } finally {
      if (mountedRef.current) setLoading(false)
    }
  }, [])

  useEffect(() => {
    mountedRef.current = true
    queueMicrotask(() => {
      if (mountedRef.current) void refreshRequests()
    })
    const unsubscribe = subscribeToAccountSubmissionChanges(
      () => void refreshRequests(),
      (status, connectionError) => {
        if (!mountedRef.current) return
        setRealtimeError(
          status === 'disconnected'
            ? (connectionError?.message ?? 'Live updates are unavailable.')
            : '',
        )
        if (status === 'connected') void refreshRequests()
      },
    )

    return () => {
      mountedRef.current = false
      unsubscribe()
    }
  }, [refreshRequests])

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setFormError('')
    setMessage('')

    const submittedEmails =
      mode === 'individual' ? [email.trim()] : parseBulkEmailAddresses(bulkEmails)
    if (
      submittedEmails.length === 0 ||
      submittedEmails.some((entry) => !isEmailAddress(entry))
    ) {
      setFormError(
        mode === 'individual'
          ? 'Enter a valid email address.'
          : 'Enter valid email addresses separated by commas, semicolons, spaces, or new lines.',
      )
      return
    }
    const normalizedEmails = submittedEmails.map((entry) => entry.toLowerCase())
    if (new Set(normalizedEmails).size !== normalizedEmails.length) {
      setFormError('Remove duplicate email addresses from your submission.')
      return
    }

    setSaving(true)
    try {
      await submitAccountRequests(normalizedEmails, platform, notes.trim())
      await refreshRequests()
      setEmail('')
      setBulkEmails('')
      setNotes('')
      const accountCount = `${normalizedEmails.length} account${normalizedEmails.length === 1 ? '' : 's'}`
      setMessage(
        isAdmin
          ? `${accountCount} added to voting accounts immediately.`
          : `${accountCount} sent for admin approval.`,
      )
    } catch (submitFailure: unknown) {
      setFormError(
        submitFailure instanceof Error
          ? submitFailure.message
          : 'Unable to send account submissions for review.',
      )
    } finally {
      setSaving(false)
    }
  }

  return (
    <main className="dashboard-shell account-submission-shell">
      <DashboardSidebar />
      <section className="dashboard-main admin-main account-submission-main">
        <header className="admin-header">
          <div className="admin-brand">
            <span className="admin-brand-icon" aria-hidden="true">
              <MailPlus size={23} />
            </span>
            <div>
              <h1>Submit Accounts</h1>
              <p>
                {isAdmin
                  ? 'Admin-submitted accounts are added to the voting lists immediately.'
                  : 'Send voting accounts to an admin for review.'}
              </p>
            </div>
          </div>
        </header>

        <section
          className="admin-form-panel account-submission-form-panel"
          aria-labelledby="member-submit-title"
        >
          <div className="admin-panel-heading account-submission-panel-heading">
            <div>
              <h2 id="member-submit-title">
                <ShieldCheck size={16} aria-hidden="true" />
                Submit Voting Account
              </h2>
            </div>
            <div
              className="admin-mode-switch account-submission-mode-switch"
              aria-label="Submission mode"
            >
              <button
                className={mode === 'individual' ? 'is-active' : ''}
                type="button"
                aria-pressed={mode === 'individual'}
                onClick={() => setMode('individual')}
              >
                Individual
              </button>
              <button
                className={mode === 'bulk' ? 'is-active' : ''}
                type="button"
                aria-pressed={mode === 'bulk'}
                onClick={() => setMode('bulk')}
              >
                Bulk Submit
              </button>
            </div>
          </div>

          <form
            className="admin-account-form account-submission-form"
            onSubmit={(event) => void submit(event)}
          >
            <div className="admin-form-field account-submission-email-field">
              <label htmlFor="member-account-input">
                {mode === 'individual' ? 'Email Address' : 'Email Address List'}{' '}
                <span aria-hidden="true">*</span>
              </label>
              {mode === 'individual' ? (
                <div className="admin-input-wrap account-submission-input-wrap">
                  <input
                    id="member-account-input"
                    type="email"
                    autoComplete="off"
                    placeholder="account@example.com"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    required
                  />
                </div>
              ) : (
                <>
                  <textarea
                    id="member-account-input"
                    value={bulkEmails}
                    onChange={(event) => setBulkEmails(event.target.value)}
                    placeholder={'account1@example.com\naccount2@example.com'}
                    rows={3}
                    required
                  />
                </>
              )}
            </div>

            <fieldset className="admin-form-field admin-platform-field account-submission-platform-field">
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
                  <img src="/images/mascots/tbo_logo.jpg" alt="" />
                  <span className="account-submission-platform-label">
                    Thailand Box Office
                  </span>
                </button>
              </div>
            </fieldset>

            <div className="admin-form-field account-submission-notes-field">
              <label htmlFor="member-account-notes">Optional Notes</label>
              <div className="admin-input-wrap account-submission-input-wrap">
                <input
                  id="member-account-notes"
                  type="text"
                  placeholder="Optional account notes"
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                />
              </div>
            </div>

            <div
              className="admin-form-feedback account-submission-feedback"
              aria-live="polite"
            >
              {formError && (
                <p className="admin-form-error" role="alert">
                  {formError}
                </p>
              )}
              {message && (
                <p className="admin-form-message" role="status">
                  {message}
                </p>
              )}
              {realtimeError && (
                <p className="admin-form-error" role="status">
                  Live history updates are unavailable: {realtimeError}
                </p>
              )}
            </div>

            <button
              className="admin-submit-button account-submission-submit"
              type="submit"
              disabled={saving}
            >
              <Send size={15} aria-hidden="true" />
              {saving ? 'Submitting…' : 'Submit Account'}
            </button>
          </form>
        </section>

        <section
          className="member-submission-history"
          aria-labelledby="team-submissions-title"
        >
          <header className="admin-accounts-heading">
            <div>
              <h2 id="team-submissions-title">Team Submission History</h2>
              <p>See account batches submitted by every team member, including admins.</p>
            </div>
            <strong>
              {batches.length} submission{batches.length === 1 ? '' : 's'}
            </strong>
          </header>
          {loading && <p role="status">Loading team submission history…</p>}
          {!loading && historyError && (
            <p className="dashboard-data-error" role="alert">
              {historyError}
            </p>
          )}
          {!loading && !historyError && batches.length === 0 && (
            <p className="admin-history-empty">
              No account submissions have been made yet.
            </p>
          )}
          {!loading && !historyError && batches.length > 0 && (
            <div className="admin-accounts-table-wrap">
              <table className="admin-accounts-table">
                <thead>
                  <tr>
                    <th scope="col">Submitted by</th>
                    <th scope="col">Date and time</th>
                    <th scope="col">Gmail accounts</th>
                    <th scope="col">Platform</th>
                    <th scope="col">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {batches.map((batch) => (
                    <tr key={batch.submission_batch_id}>
                      <td>@{batch.submitter_name}</td>
                      <td>
                        <time dateTime={batch.created_at}>
                          {dateTimeFormatter.format(new Date(batch.created_at))}
                        </time>
                      </td>
                      <td className="submission-account-count-cell">
                        <strong className="submission-desktop-account-count">
                          {batch.total_accounts}
                        </strong>
                        <span className="submission-mobile-account-summary">
                          {batch.total_accounts}{' '}
                          {batch.platform === 'line' ? 'LINE' : 'TBO'} Gmail
                        </span>
                      </td>
                      <td className="submission-platform-cell">
                        {batch.platform === 'line' ? 'LINE' : 'Thailand Box Office'}
                      </td>
                      <td>
                        <SubmissionBatchStatuses batch={batch} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </section>
    </main>
  )
}

function SubmissionBatchStatuses({ batch }: { batch: AccountSubmissionBatch }) {
  const statuses: {
    label: string
    count: number
    className: string
    reviewers: string[]
  }[] = [
    {
      label: 'Pending',
      count: batch.pending_accounts,
      className: 'pending',
      reviewers: [],
    },
    {
      label: 'Accepted',
      count: batch.approved_accounts,
      className: 'approved',
      reviewers: batch.approved_by_admins ?? [],
    },
    {
      label: 'Rejected',
      count: batch.rejected_accounts,
      className: 'rejected',
      reviewers: batch.rejected_by_admins ?? [],
    },
  ].filter((status) => status.count > 0)

  return (
    <div
      className="submission-batch-statuses"
      role="group"
      aria-label="Submission statuses"
    >
      {statuses.map((status) => (
        <span
          className={`submission-batch-status submission-batch-status--${status.className}`}
          key={status.className}
        >
          {status.reviewers.length > 0
            ? `${status.label} by ${
                status.reviewers.length === 1 ? 'admin' : 'admins'
              } ${status.reviewers.join(', ')}`
            : status.className === 'pending'
              ? `${status.label}: ${status.count}`
              : status.label}
        </span>
      ))}
    </div>
  )
}

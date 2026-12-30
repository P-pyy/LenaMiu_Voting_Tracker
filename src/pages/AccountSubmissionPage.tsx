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
import { languageLocales, useLanguage } from '../contexts/LanguageContext'

type SubmissionMode = 'individual' | 'bulk'

function formatDateTime(value: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Manila',
  }).format(new Date(value))
}

function getAvailabilityMinutesRemaining(
  nextAvailabilityAt: string | null,
  currentTime: number,
): number | null {
  if (!nextAvailabilityAt) return null
  const availableAt = Date.parse(nextAvailabilityAt)
  if (!Number.isFinite(availableAt)) return null
  return Math.max(1, Math.ceil((availableAt - currentTime) / 60_000))
}

export default function AccountSubmissionPage() {
  const { language, t } = useLanguage()
  const locale = languageLocales[language]
  const { profile } = useAuth()
  const isAdmin = profile?.role === 'admin'
  const [mode, setMode] = useState<SubmissionMode>('individual')
  const [platform, setPlatform] = useState<AccountPlatform>('line')
  const [email, setEmail] = useState('')
  const [bulkEmails, setBulkEmails] = useState('')
  const [batches, setBatches] = useState<AccountSubmissionBatch[]>([])
  const [currentTime, setCurrentTime] = useState(() => Date.now())
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [historyError, setHistoryError] = useState('')
  const [formError, setFormError] = useState('')
  const [message, setMessage] = useState('')
  const [realtimeError, setRealtimeError] = useState('')
  const mountedRef = useRef(false)
  const requestIdRef = useRef(0)

  const refreshRequests = useCallback(async () => {
    if (!mountedRef.current) return
    const requestId = ++requestIdRef.current
    try {
      const result = await listAccountSubmissionBatches()
      if (mountedRef.current && requestId === requestIdRef.current) {
        setBatches(result)
        setCurrentTime(Date.now())
        setHistoryError('')
      }
    } catch (loadFailure: unknown) {
      if (mountedRef.current && requestId === requestIdRef.current) {
        setHistoryError(
          accountSubmissionErrorMessage(
            loadFailure,
            'Unable to load the team account submission history.',
          ),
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
        if (status === 'reconnected') void refreshRequests()
      },
    )

    return () => {
      mountedRef.current = false
      requestIdRef.current += 1
      unsubscribe()
    }
  }, [refreshRequests])

  useEffect(() => {
    if (!batches.some((batch) => batch.pending_availability_accounts > 0)) return
    const timer = window.setInterval(() => setCurrentTime(Date.now()), 60_000)
    return () => window.clearInterval(timer)
  }, [batches])

  useEffect(() => {
    const nextAvailabilityTime = Math.min(
      ...batches
        .filter((batch) => batch.pending_availability_accounts > 0)
        .map((batch) =>
          batch.next_availability_at
            ? Date.parse(batch.next_availability_at)
            : Number.POSITIVE_INFINITY,
        ),
    )
    if (!Number.isFinite(nextAvailabilityTime)) return

    const timer = window.setTimeout(
      () => void refreshRequests(),
      Math.max(1_000, nextAvailabilityTime - Date.now() + 100),
    )
    return () => window.clearTimeout(timer)
  }, [batches, refreshRequests])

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
      await submitAccountRequests(normalizedEmails, platform, '')
      await refreshRequests()
      setEmail('')
      setBulkEmails('')
      setMessage(
        isAdmin
          ? 'Accounts submitted. They will appear on the dashboard after 60 minutes.'
          : 'Submission sent for admin approval. Accepted accounts appear 60 minutes after approval.',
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
              <h1>{t('Submit Accounts')}</h1>
              <p>
                {isAdmin
                  ? t(
                      'Admin-submitted accounts appear on the dashboard 60 minutes after submission.',
                    )
                  : t(
                      'Send voting accounts to an admin for review. Accepted accounts appear 60 minutes after approval.',
                    )}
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
                {t('Submit Voting Account')}
              </h2>
            </div>
            <div
              className="admin-mode-switch account-submission-mode-switch"
              aria-label={t('Submission mode')}
            >
              <button
                className={mode === 'individual' ? 'is-active' : ''}
                type="button"
                aria-pressed={mode === 'individual'}
                onClick={() => setMode('individual')}
              >
                {t('Individual')}
              </button>
              <button
                className={mode === 'bulk' ? 'is-active' : ''}
                type="button"
                aria-pressed={mode === 'bulk'}
                onClick={() => setMode('bulk')}
              >
                {t('Bulk Submit')}
              </button>
            </div>
          </div>

          <form
            className="admin-account-form account-submission-form"
            onSubmit={(event) => void submit(event)}
          >
            <div className="admin-form-field account-submission-email-field">
              <label htmlFor="member-account-input">
                {t(mode === 'individual' ? 'Email Address' : 'Email Address List')}{' '}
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
                {t('Registration Platform')} <span aria-hidden="true">*</span>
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

            <div
              className="admin-form-feedback account-submission-feedback"
              aria-live="polite"
            >
              {formError && (
                <p className="admin-form-error" role="alert">
                  {t(formError)}
                </p>
              )}
              {message && (
                <p className="admin-form-message" role="status">
                  {t(message)}
                </p>
              )}
              {realtimeError && (
                <p className="admin-form-error" role="status">
                  {t('Live history updates are unavailable: {error}', {
                    error: t(realtimeError),
                  })}
                </p>
              )}
            </div>

            <button
              className="admin-submit-button account-submission-submit"
              type="submit"
              disabled={saving}
            >
              <Send size={15} aria-hidden="true" />
              {saving ? t('Submitting…') : t('Submit Account')}
            </button>
          </form>
        </section>

        <section
          className="member-submission-history"
          aria-labelledby="submission-history-title"
        >
          <header className="admin-accounts-heading">
            <div>
              <h2 id="submission-history-title">{t('Submission History')}</h2>
            </div>
            <strong>
              {batches.length === 1
                ? t('1 submission')
                : t('{count} submissions', { count: batches.length })}
            </strong>
          </header>
          {loading && <p role="status">{t('Loading submission history…')}</p>}
          {!loading && historyError && (
            <p className="dashboard-data-error" role="alert">
              {t(historyError)}
            </p>
          )}
          {!loading && !historyError && batches.length === 0 && (
            <p className="admin-history-empty">
              {t('No account submissions have been made yet.')}
            </p>
          )}
          {!loading && !historyError && batches.length > 0 && (
            <div className="admin-accounts-table-wrap">
              <table className="admin-accounts-table">
                <thead>
                  <tr>
                    <th scope="col">{t('Submitted by')}</th>
                    <th scope="col">{t('Date and time')}</th>
                    <th scope="col">{t('Gmail accounts')}</th>
                    <th scope="col">{t('Platform')}</th>
                    <th scope="col">{t('Status')}</th>
                  </tr>
                </thead>
                <tbody>
                  {batches.map((batch) => (
                    <tr key={batch.submission_batch_id}>
                      <td>@{batch.submitter_name}</td>
                      <td>
                        <time dateTime={batch.created_at}>
                          {formatDateTime(batch.created_at, locale)}
                        </time>
                      </td>
                      <td className="submission-account-count-cell">
                        <strong className="submission-desktop-account-count">
                          {batch.total_accounts}
                        </strong>
                        <span className="submission-account-summary">
                          {batch.total_accounts}{' '}
                          {batch.platform === 'line' ? 'LINE' : 'TBO'} {t('Gmail')}
                        </span>
                      </td>
                      <td className="submission-platform-cell">
                        {batch.platform === 'line' ? 'LINE' : t('Thailand Box Office')}
                      </td>
                      <td>
                        <SubmissionBatchStatuses
                          batch={batch}
                          currentTime={currentTime}
                        />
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

function SubmissionBatchStatuses({
  batch,
  currentTime,
}: {
  batch: AccountSubmissionBatch
  currentTime: number
}) {
  const { t } = useLanguage()
  const pendingAvailability = batch.pending_availability_accounts > 0
  const availabilityMinutes = getAvailabilityMinutesRemaining(
    batch.next_availability_at,
    currentTime,
  )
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
  ].filter(
    (status) =>
      status.count > 0 && !(pendingAvailability && status.className === 'approved'),
  )

  return (
    <div
      className="submission-batch-statuses"
      role="group"
      aria-label={t('Submission statuses')}
    >
      {statuses.map((status) => (
        <span
          className={`submission-batch-status submission-batch-status--${status.className}`}
          key={status.className}
        >
          {status.reviewers.length > 0
            ? t(
                status.reviewers.length === 1
                  ? '{status} by admin {reviewers}'
                  : '{status} by admins {reviewers}',
                {
                  status: t(status.label),
                  reviewers: status.reviewers.join(', '),
                },
              )
            : status.className === 'pending'
              ? t('{status}: {count}', { status: t(status.label), count: status.count })
              : t(status.label)}
        </span>
      ))}
      {pendingAvailability && (
        <span
          className="submission-batch-status submission-batch-status--availability-pending"
          aria-label={
            availabilityMinutes === null
              ? t('Availability time unavailable')
              : t('Accounts available in {minutes} minutes', {
                  minutes: availabilityMinutes,
                })
          }
        >
          {availabilityMinutes === null
            ? t('Availability time unavailable')
            : `${t('Pending')}: ${t(
                availabilityMinutes === 1 ? '1 min' : '{minutes} mins',
                { minutes: availabilityMinutes },
              )}`}
        </span>
      )}
    </div>
  )
}

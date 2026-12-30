import { Check, MailPlus, X } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import {
  accountSubmissionErrorMessage,
  approveAccountSubmissionBatch,
  listAccountSubmissionBatches,
  rejectAccountSubmissionBatch,
  subscribeToAccountSubmissionChanges,
} from '../../services/accountSubmissions'
import type { AccountSubmissionBatch } from '../../types/dashboard'
import { languageLocales, useLanguage } from '../../contexts/LanguageContext'

type ReviewAction = 'accept' | 'reject'

export default function PendingAccountSubmissions() {
  const { language, t } = useLanguage()
  const dateTimeFormatter = new Intl.DateTimeFormat(languageLocales[language], {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Manila',
  })
  const [batches, setBatches] = useState<AccountSubmissionBatch[]>([])
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [busyAction, setBusyAction] = useState<ReviewAction | null>(null)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const mountedRef = useRef(false)
  const requestIdRef = useRef(0)

  const refresh = useCallback(async () => {
    if (!mountedRef.current) return
    const requestId = ++requestIdRef.current
    try {
      const result = await listAccountSubmissionBatches()
      if (mountedRef.current && requestId === requestIdRef.current) {
        setBatches(result)
        setError('')
      }
    } catch (loadFailure: unknown) {
      if (mountedRef.current && requestId === requestIdRef.current) {
        setError(
          accountSubmissionErrorMessage(
            loadFailure,
            'Unable to load pending account submissions.',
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
      if (mountedRef.current) void refresh()
    })
    const unsubscribe = subscribeToAccountSubmissionChanges(
      () => void refresh(),
      (status, connectionError) => {
        if (!mountedRef.current) return
        if (status === 'disconnected') {
          setError(
            connectionError?.message
              ? connectionError.message
              : 'Live account request updates failed.',
          )
        } else {
          setError('')
          if (status === 'reconnected') void refresh()
        }
      },
    )
    return () => {
      mountedRef.current = false
      requestIdRef.current += 1
      unsubscribe()
    }
  }, [refresh])

  const pendingBatches = batches.filter((batch) => batch.pending_accounts > 0)
  const pendingAccountCount = pendingBatches.reduce(
    (total, batch) => total + batch.pending_accounts,
    0,
  )

  const review = async (batch: AccountSubmissionBatch, action: ReviewAction) => {
    setBusyId(batch.submission_batch_id)
    setBusyAction(action)
    setError('')
    setMessage('')
    try {
      const reviewedCount =
        action === 'accept'
          ? await approveAccountSubmissionBatch(batch.submission_batch_id)
          : await rejectAccountSubmissionBatch(batch.submission_batch_id)
      await refresh()
      setMessage(
        action === 'accept'
          ? 'Accepted. These accounts appear on the dashboard 60 minutes after approval.'
          : `Rejected all ${reviewedCount} pending accounts submitted by @${batch.submitter_name}.`,
      )
    } catch (reviewFailure: unknown) {
      setError(
        accountSubmissionErrorMessage(
          reviewFailure,
          'Unable to review this account submission batch.',
        ),
      )
    } finally {
      setBusyId(null)
      setBusyAction(null)
    }
  }

  return (
    <section
      className="admin-accounts-panel"
      aria-labelledby="pending-account-submissions"
    >
      <div className="admin-accounts-heading">
        <div>
          <h2 id="pending-account-submissions">
            <MailPlus size={18} aria-hidden="true" />
            {t('Pending Account Submissions')}
          </h2>
        </div>
        <strong className="admin-pending-count">
          {t('Pending accounts: {count}', { count: pendingAccountCount })}
        </strong>
      </div>

      {error && (
        <p className="dashboard-data-error" role="alert">
          {t(error)}
        </p>
      )}
      {message && (
        <p className="admin-form-message" role="status">
          {t(message)}
        </p>
      )}
      {loading && <p role="status">{t('Loading pending submissions…')}</p>}
      {!loading && !error && pendingBatches.length === 0 && (
        <p className="admin-history-empty">
          {t('There are no pending account submissions.')}
        </p>
      )}
      {!loading && pendingBatches.length > 0 && (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th scope="col">{t('Submitted by')}</th>
                <th scope="col">{t('Date')}</th>
                <th scope="col">{t('Accounts (total / pending)')}</th>
                <th scope="col">{t('Platform')}</th>
                <th scope="col">{t('Review')}</th>
              </tr>
            </thead>
            <tbody>
              {pendingBatches.map((batch) => {
                const submitter = `@${batch.submitter_name}`
                const isBusy = busyId === batch.submission_batch_id

                return (
                  <tr key={batch.submission_batch_id}>
                    <td data-label={t('Submitted by')}>{submitter}</td>
                    <td data-label={t('Date')}>
                      <time dateTime={batch.created_at}>
                        {dateTimeFormatter.format(new Date(batch.created_at))}
                      </time>
                    </td>
                    <td data-label={t('Accounts (total / pending)')}>
                      {t('{total} submitted ({pending} pending)', {
                        total: batch.total_accounts,
                        pending: batch.pending_accounts,
                      })}
                    </td>
                    <td data-label={t('Platform')}>
                      {batch.platform === 'line' ? 'LINE' : t('Thailand Box Office')}
                    </td>
                    <td data-label={t('Review')}>
                      <div className="account-submission-review-actions">
                        <button
                          className="account-submission-approve"
                          type="button"
                          aria-label={t('Accept all pending accounts from {submitter}', {
                            submitter,
                          })}
                          disabled={busyId !== null}
                          onClick={() => void review(batch, 'accept')}
                        >
                          <Check size={14} aria-hidden="true" />
                          {isBusy && busyAction === 'accept'
                            ? t('Accepting…')
                            : t('Accept all')}
                        </button>
                        <button
                          className="account-submission-reject"
                          type="button"
                          aria-label={t('Reject all pending accounts from {submitter}', {
                            submitter,
                          })}
                          disabled={busyId !== null}
                          onClick={() => void review(batch, 'reject')}
                        >
                          <X size={14} aria-hidden="true" />
                          {isBusy && busyAction === 'reject'
                            ? t('Rejecting…')
                            : t('Reject all')}
                        </button>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}

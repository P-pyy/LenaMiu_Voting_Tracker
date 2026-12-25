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

const dateTimeFormatter = new Intl.DateTimeFormat('en-PH', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'Asia/Manila',
})

type ReviewAction = 'accept' | 'reject'

export default function PendingAccountSubmissions() {
  const [batches, setBatches] = useState<AccountSubmissionBatch[]>([])
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [busyAction, setBusyAction] = useState<ReviewAction | null>(null)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const mountedRef = useRef(false)

  const refresh = useCallback(async () => {
    try {
      const result = await listAccountSubmissionBatches()
      if (mountedRef.current) {
        setBatches(result)
        setError('')
      }
    } catch (loadFailure: unknown) {
      if (mountedRef.current) {
        setError(
          accountSubmissionErrorMessage(
            loadFailure,
            'Unable to load pending account submissions.',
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
      if (mountedRef.current) void refresh()
    })
    const unsubscribe = subscribeToAccountSubmissionChanges(
      () => void refresh(),
      (status, connectionError) => {
        if (!mountedRef.current) return
        if (status === 'disconnected') {
          setError(connectionError?.message ?? 'Live account request updates failed.')
        } else {
          setError('')
          void refresh()
        }
      },
    )
    return () => {
      mountedRef.current = false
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
      const verb = action === 'accept' ? 'Accepted' : 'Rejected'
      setMessage(
        `${verb} all ${reviewedCount} pending account${reviewedCount === 1 ? '' : 's'} submitted by @${batch.submitter_name}.`,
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
            Pending Account Submissions
          </h2>
          <p>Accept or reject each member’s complete submission.</p>
        </div>
        <strong className="admin-pending-count">
          {pendingAccountCount} pending account
          {pendingAccountCount === 1 ? '' : 's'}
        </strong>
      </div>

      {error && (
        <p className="dashboard-data-error" role="alert">
          {error}
        </p>
      )}
      {message && (
        <p className="admin-form-message" role="status">
          {message}
        </p>
      )}
      {loading && <p role="status">Loading pending submissions…</p>}
      {!loading && !error && pendingBatches.length === 0 && (
        <p className="admin-history-empty">There are no pending account submissions.</p>
      )}
      {!loading && pendingBatches.length > 0 && (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th scope="col">Submitted by</th>
                <th scope="col">Date</th>
                <th scope="col">Accounts (total / pending)</th>
                <th scope="col">Platform</th>
                <th scope="col">Review</th>
              </tr>
            </thead>
            <tbody>
              {pendingBatches.map((batch) => {
                const submitter = `@${batch.submitter_name}`
                const isBusy = busyId === batch.submission_batch_id

                return (
                  <tr key={batch.submission_batch_id}>
                    <td data-label="Submitted by">{submitter}</td>
                    <td data-label="Date">
                      <time dateTime={batch.created_at}>
                        {dateTimeFormatter.format(new Date(batch.created_at))}
                      </time>
                    </td>
                    <td data-label="Accounts (total / pending)">
                      {batch.total_accounts} submitted ({batch.pending_accounts} pending)
                    </td>
                    <td data-label="Platform">
                      {batch.platform === 'line' ? 'LINE' : 'Thailand Box Office'}
                    </td>
                    <td data-label="Review">
                      <div className="account-submission-review-actions">
                        <button
                          className="account-submission-approve"
                          type="button"
                          aria-label={`Accept all pending accounts from ${submitter}`}
                          disabled={busyId !== null}
                          onClick={() => void review(batch, 'accept')}
                        >
                          <Check size={14} aria-hidden="true" />
                          {isBusy && busyAction === 'accept'
                            ? 'Accepting…'
                            : 'Accept all'}
                        </button>
                        <button
                          className="account-submission-reject"
                          type="button"
                          aria-label={`Reject all pending accounts from ${submitter}`}
                          disabled={busyId !== null}
                          onClick={() => void review(batch, 'reject')}
                        >
                          <X size={14} aria-hidden="true" />
                          {isBusy && busyAction === 'reject'
                            ? 'Rejecting…'
                            : 'Reject all'}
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

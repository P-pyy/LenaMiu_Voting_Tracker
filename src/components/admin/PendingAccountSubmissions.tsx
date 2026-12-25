import { Check, MailPlus, X } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import {
  accountSubmissionErrorMessage,
  approveAccountRequest,
  listPendingAccountSubmissionRequests,
  rejectAccountRequest,
  subscribeToAccountSubmissionChanges,
} from '../../services/accountSubmissions'
import type { AccountSubmissionRequest } from '../../types/dashboard'

const dateTimeFormatter = new Intl.DateTimeFormat('en-PH', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'Asia/Manila',
})

export default function PendingAccountSubmissions() {
  const [requests, setRequests] = useState<AccountSubmissionRequest[]>([])
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const mountedRef = useRef(false)

  const refresh = useCallback(async () => {
    try {
      const result = await listPendingAccountSubmissionRequests()
      if (mountedRef.current) {
        setRequests(result)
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

  const review = async (request: AccountSubmissionRequest, approve: boolean) => {
    setBusyId(request.id)
    setError('')
    setMessage('')
    try {
      if (approve) await approveAccountRequest(request.id)
      else await rejectAccountRequest(request.id)
      await refresh()
      setMessage(
        `${request.email} ${approve ? 'approved and added to voting accounts' : 'rejected'}.`,
      )
    } catch (reviewFailure: unknown) {
      setError(
        accountSubmissionErrorMessage(
          reviewFailure,
          'Unable to review this account submission.',
        ),
      )
    } finally {
      setBusyId(null)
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
          <p>Approve accounts to add them to the voting lists.</p>
        </div>
        <strong className="admin-pending-count">{requests.length} pending</strong>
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
      {!loading && !error && requests.length === 0 && (
        <p className="admin-history-empty">There are no pending account submissions.</p>
      )}
      {!loading && requests.length > 0 && (
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th scope="col">Email</th>
                <th scope="col">Platform</th>
                <th scope="col">Submitted by</th>
                <th scope="col">Date</th>
                <th scope="col">Notes</th>
                <th scope="col">Review</th>
              </tr>
            </thead>
            <tbody>
              {requests.map((request) => (
                <tr key={request.id}>
                  <td>{request.email}</td>
                  <td>{request.platform === 'line' ? 'LINE' : 'Thailand Box Office'}</td>
                  <td>@{request.submitter_name ?? request.submitted_by}</td>
                  <td>
                    <time dateTime={request.created_at}>
                      {dateTimeFormatter.format(new Date(request.created_at))}
                    </time>
                  </td>
                  <td>{request.notes || '—'}</td>
                  <td>
                    <div className="account-submission-review-actions">
                      <button
                        className="account-submission-approve"
                        type="button"
                        disabled={busyId !== null}
                        onClick={() => void review(request, true)}
                      >
                        <Check size={14} aria-hidden="true" />
                        {busyId === request.id ? 'Saving…' : 'Approve'}
                      </button>
                      <button
                        className="account-submission-reject"
                        type="button"
                        disabled={busyId !== null}
                        onClick={() => void review(request, false)}
                      >
                        <X size={14} aria-hidden="true" />
                        Reject
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}

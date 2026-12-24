import { useEffect, useRef, useState } from 'react'
import {
  getOpenInboxEmail,
  listOpenInboxEmails,
  type OpenInboxEmailDetails,
  type OpenInbox,
  type OpenInboxEmailPage,
} from '../../services/openInboxAdmin'

interface OpenInboxMessagesProps {
  inbox: OpenInbox
}

function getErrorMessage(failure: unknown): string {
  return failure instanceof Error ? failure.message : 'Unable to load inbox messages.'
}

function formatReceivedAt(value: string): string {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? 'Unknown date' : date.toLocaleString()
}

export default function OpenInboxMessages({ inbox }: OpenInboxMessagesProps) {
  const [page, setPage] = useState(1)
  const [reloadKey, setReloadKey] = useState(0)
  const [emailPage, setEmailPage] = useState<OpenInboxEmailPage | null>(null)
  const [loading, setLoading] = useState(true)
  const [listError, setListError] = useState('')
  const [expandedEmailId, setExpandedEmailId] = useState('')
  const [emailDetails, setEmailDetails] = useState<OpenInboxEmailDetails | null>(null)
  const [detailsLoading, setDetailsLoading] = useState(false)
  const [detailsError, setDetailsError] = useState('')
  const detailsControllerRef = useRef<AbortController | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    void listOpenInboxEmails(inbox.id, page, controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) setEmailPage(result)
      })
      .catch((failure: unknown) => {
        if (!controller.signal.aborted) setListError(getErrorMessage(failure))
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })

    return () => controller.abort()
  }, [inbox.id, page, reloadKey])

  useEffect(
    () => () => {
      detailsControllerRef.current?.abort()
    },
    [],
  )

  const prepareForReload = () => {
    setLoading(true)
    setListError('')
    setExpandedEmailId('')
    setEmailDetails(null)
    setDetailsLoading(false)
    setDetailsError('')
    detailsControllerRef.current?.abort()
  }

  const handleRefresh = () => {
    prepareForReload()
    setReloadKey((current) => current + 1)
  }

  const handlePageChange = (nextPage: number) => {
    prepareForReload()
    setPage(nextPage)
  }

  const toggleEmailDetails = async (emailId: string) => {
    if (expandedEmailId === emailId) {
      detailsControllerRef.current?.abort()
      setExpandedEmailId('')
      setEmailDetails(null)
      setDetailsError('')
      setDetailsLoading(false)
      return
    }

    detailsControllerRef.current?.abort()
    const controller = new AbortController()
    detailsControllerRef.current = controller
    setExpandedEmailId(emailId)
    setEmailDetails(null)
    setDetailsError('')
    setDetailsLoading(true)

    try {
      const result = await getOpenInboxEmail(emailId, controller.signal)
      if (!controller.signal.aborted) setEmailDetails(result)
    } catch (failure: unknown) {
      if (!controller.signal.aborted) setDetailsError(getErrorMessage(failure))
    } finally {
      if (!controller.signal.aborted) setDetailsLoading(false)
    }
  }

  return (
    <section
      className="bulk-inbox-messages"
      id={`openinbox-messages-${inbox.id}`}
      aria-label={`Messages in ${inbox.email}`}
    >
      <div className="bulk-inbox-messages-heading">
        <div>
          <h3>Inbox messages</h3>
          <p>{inbox.email}</p>
        </div>
        <button
          className="bulk-inbox-secondary-button"
          type="button"
          onClick={handleRefresh}
          disabled={loading}
        >
          Refresh messages
        </button>
      </div>

      {loading && <p role="status">Loading messages…</p>}
      {listError && (
        <p className="bulk-inbox-error" role="alert">
          {listError}
        </p>
      )}
      {!loading && !listError && emailPage?.emails.length === 0 && (
        <p>No messages have arrived in this inbox yet.</p>
      )}

      {!loading && !listError && emailPage && emailPage.emails.length > 0 && (
        <>
          <div className="bulk-inbox-message-list">
            {emailPage.emails.map((email) => (
              <article className="bulk-inbox-message" key={email.id}>
                <div className="bulk-inbox-message-heading">
                  <div>
                    <h4>{email.subject || '(No subject)'}</h4>
                    <p>
                      From {email.from} · {formatReceivedAt(email.receivedAt)}
                    </p>
                  </div>
                  <span>{email.isRead ? 'Read' : 'Unread'}</span>
                </div>
                {email.preview && (
                  <p className="bulk-inbox-message-preview">{email.preview}</p>
                )}
                {email.codes.length > 0 && (
                  <div className="bulk-inbox-message-codes">
                    <strong>Detected codes</strong>
                    {email.codes.map((code, index) => (
                      <code key={`${email.id}-${index}`}>{code}</code>
                    ))}
                  </div>
                )}
                {email.hasAttachments && <p>This email has attachments.</p>}
                <button
                  className="bulk-inbox-secondary-button"
                  type="button"
                  onClick={() => void toggleEmailDetails(email.id)}
                  disabled={detailsLoading && expandedEmailId !== email.id}
                >
                  {detailsLoading && expandedEmailId === email.id
                    ? 'Loading email…'
                    : expandedEmailId === email.id
                      ? 'Hide full email'
                      : 'Read full email'}
                </button>
                {expandedEmailId === email.id && (
                  <>
                    {detailsError && (
                      <p className="bulk-inbox-error" role="alert">
                        {detailsError}
                      </p>
                    )}
                    {emailDetails && (
                      <pre className="bulk-inbox-message-body">{emailDetails.text}</pre>
                    )}
                  </>
                )}
              </article>
            ))}
          </div>

          <div className="bulk-inbox-message-pagination">
            <span>
              Page {emailPage.page} · {emailPage.total} messages
            </span>
            <div>
              <button
                className="bulk-inbox-secondary-button"
                type="button"
                onClick={() => handlePageChange(Math.max(1, page - 1))}
                disabled={page <= 1 || loading}
              >
                Previous
              </button>
              <button
                className="bulk-inbox-secondary-button"
                type="button"
                onClick={() => handlePageChange(page + 1)}
                disabled={!emailPage.hasMore || loading}
              >
                Next
              </button>
            </div>
          </div>
        </>
      )}
    </section>
  )
}

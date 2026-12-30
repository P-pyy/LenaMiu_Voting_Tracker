import { useEffect, useRef, useState } from 'react'
import {
  getOpenInboxEmail,
  listOpenInboxEmails,
  type OpenInboxEmailDetails,
  type OpenInbox,
  type OpenInboxEmail,
  type OpenInboxEmailPage,
} from '../../services/openInboxAdmin'
import { languageLocales, useLanguage } from '../../contexts/LanguageContext'

interface OpenInboxMessagesProps {
  inbox: OpenInbox
}

const TBO_MESSAGE_RETENTION_MS = 5 * 60 * 1000

function getErrorMessage(failure: unknown, fallback: string): string {
  return failure instanceof Error ? failure.message : fallback
}

function formatReceivedAt(value: string, locale: string): string {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? 'Unknown date' : date.toLocaleString(locale)
}

function isTboOfficialEmail(email: OpenInboxEmail): boolean {
  const source = `${email.subject} ${email.from}`.toLowerCase()
  return source.includes('tbo awards official')
}

function getTboVerificationExpiry(email: OpenInboxEmail): number | null {
  if (!isTboOfficialEmail(email) || email.codes.length === 0) return null
  const receivedAt = Date.parse(email.receivedAt)
  return Number.isNaN(receivedAt) ? null : receivedAt + TBO_MESSAGE_RETENTION_MS
}

export default function OpenInboxMessages({ inbox }: OpenInboxMessagesProps) {
  const { language, t } = useLanguage()
  const locale = languageLocales[language]
  const [page, setPage] = useState(1)
  const [reloadKey, setReloadKey] = useState(0)
  const [emailPage, setEmailPage] = useState<OpenInboxEmailPage | null>(null)
  const [currentTime, setCurrentTime] = useState(() => Date.now())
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
        if (!controller.signal.aborted) {
          setListError(getErrorMessage(failure, 'Unable to load inbox messages.'))
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })

    return () => controller.abort()
  }, [inbox.id, page, reloadKey, t])

  useEffect(() => {
    const nextExpiry = emailPage?.emails.reduce<number | null>((nearest, email) => {
      const expiry = getTboVerificationExpiry(email)
      return expiry !== null && expiry > currentTime
        ? nearest === null
          ? expiry
          : Math.min(nearest, expiry)
        : nearest
    }, null)
    if (nextExpiry === null || nextExpiry === undefined) return

    const timeoutId = window.setTimeout(
      () => setCurrentTime(Date.now()),
      Math.max(0, nextExpiry - Date.now()),
    )
    return () => window.clearTimeout(timeoutId)
  }, [currentTime, emailPage])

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
      if (!controller.signal.aborted) {
        setDetailsError(getErrorMessage(failure, 'Unable to load inbox messages.'))
      }
    } finally {
      if (!controller.signal.aborted) setDetailsLoading(false)
    }
  }

  const visibleEmails =
    emailPage?.emails.filter((email) => {
      const expiry = getTboVerificationExpiry(email)
      return expiry === null || expiry > currentTime
    }) ?? []
  const expiredTboMessageCount = (emailPage?.emails.length ?? 0) - visibleEmails.length
  const expirationNotice =
    expiredTboMessageCount === 1
      ? t(
          'One TBO verification message is hidden from this view after 5 minutes. OpenInbox retains it.',
        )
      : t(
          '{count} TBO verification messages are hidden from this view after 5 minutes. OpenInbox retains them.',
          { count: expiredTboMessageCount },
        )

  return (
    <section
      className="bulk-inbox-messages"
      id={`openinbox-messages-${inbox.id}`}
      aria-label={t('Messages in {email}', { email: inbox.email })}
    >
      <div className="bulk-inbox-messages-heading">
        <div>
          <h3>{t('Inbox messages')}</h3>
          <p>{inbox.email}</p>
        </div>
        <button
          className="bulk-inbox-secondary-button"
          type="button"
          onClick={handleRefresh}
          disabled={loading}
        >
          {t('Refresh messages')}
        </button>
      </div>

      {loading && <p role="status">{t('Loading messages…')}</p>}
      {listError && (
        <p className="bulk-inbox-error" role="alert">
          {t(listError)}
        </p>
      )}
      {!loading && !listError && emailPage?.emails.length === 0 && (
        <p>{t('No messages have arrived in this inbox yet.')}</p>
      )}

      {!loading && !listError && emailPage && emailPage.emails.length > 0 && (
        <>
          {visibleEmails.length === 0 ? (
            <p className="bulk-inbox-expiration-note" role="status">
              {expirationNotice}
            </p>
          ) : (
            <div className="bulk-inbox-message-list">
              {visibleEmails.map((email) => {
                const tboOfficial = isTboOfficialEmail(email)
                const tboCode = tboOfficial ? email.codes[0] : undefined
                return (
                  <article className="bulk-inbox-message" key={email.id}>
                    <div className="bulk-inbox-message-heading">
                      <div>
                        <h4>{email.subject || t('(No subject)')}</h4>
                        <p>
                          {t('From {sender} · {date}', {
                            sender: email.from,
                            date: formatReceivedAt(email.receivedAt, locale),
                          })}
                        </p>
                      </div>
                      <span>{t(email.isRead ? 'Read' : 'Unread')}</span>
                    </div>
                    {!tboOfficial && email.preview && (
                      <p className="bulk-inbox-message-preview">{email.preview}</p>
                    )}
                    {tboCode ? (
                      <div className="bulk-inbox-tbo-code">
                        <span>{t('Verification code')}</span>
                        <strong>{tboCode}</strong>
                        <small>{t('Use this code for TBO verification.')}</small>
                      </div>
                    ) : email.codes.length > 0 ? (
                      <div className="bulk-inbox-message-codes">
                        <strong>{t('Detected codes')}</strong>
                        {email.codes.map((code, index) => (
                          <code key={`${email.id}-${index}`}>{code}</code>
                        ))}
                      </div>
                    ) : null}
                    {!tboOfficial && email.hasAttachments && (
                      <p>{t('This email has attachments.')}</p>
                    )}
                    {!tboOfficial && (
                      <button
                        className="bulk-inbox-secondary-button"
                        type="button"
                        onClick={() => void toggleEmailDetails(email.id)}
                        disabled={detailsLoading && expandedEmailId !== email.id}
                      >
                        {detailsLoading && expandedEmailId === email.id
                          ? t('Loading email…')
                          : expandedEmailId === email.id
                            ? t('Hide full email')
                            : t('Read full email')}
                      </button>
                    )}
                    {!tboOfficial && expandedEmailId === email.id && (
                      <>
                        {detailsError && (
                          <p className="bulk-inbox-error" role="alert">
                            {t(detailsError)}
                          </p>
                        )}
                        {emailDetails && (
                          <pre className="bulk-inbox-message-body">
                            {emailDetails.text}
                          </pre>
                        )}
                      </>
                    )}
                  </article>
                )
              })}
            </div>
          )}

          {expiredTboMessageCount > 0 && visibleEmails.length > 0 && (
            <p className="bulk-inbox-expiration-note" role="status">
              {expirationNotice}
            </p>
          )}

          <div className="bulk-inbox-message-pagination">
            <span>
              {t('Page {page} · {count} messages', {
                page: emailPage.page,
                count: visibleEmails.length,
              })}
            </span>
            <div>
              <button
                className="bulk-inbox-secondary-button"
                type="button"
                onClick={() => handlePageChange(Math.max(1, page - 1))}
                disabled={page <= 1 || loading}
              >
                {t('Previous')}
              </button>
              <button
                className="bulk-inbox-secondary-button"
                type="button"
                onClick={() => handlePageChange(page + 1)}
                disabled={!emailPage.hasMore || loading}
              >
                {t('Next')}
              </button>
            </div>
          </div>
        </>
      )}
    </section>
  )
}

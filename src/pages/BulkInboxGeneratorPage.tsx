import {
  Clipboard,
  Inbox,
  LoaderCircle,
  MailPlus,
  RefreshCw,
  Search,
  Trash2,
  X,
} from 'lucide-react'
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import DashboardSidebar from '../components/dashboard/DashboardSidebar'
import OpenInboxMessages from '../components/dashboard/OpenInboxMessages'
import {
  createOpenInbox,
  deleteOpenInbox,
  getOpenInboxAccount,
  getOpenInboxDetails,
  listOpenInboxes,
  OpenInboxAdminError,
  type OpenInbox,
  type OpenInboxAccount,
} from '../services/openInboxAdmin'
import { copyTextToClipboard } from '../utils/clipboard'
import { languageLocales, useLanguage } from '../contexts/LanguageContext'

const PAGE_SIZE = 20
const API_PAGE_SIZE = 100
const MAX_BATCH_SIZE = 100
const MESSAGE_CHECK_INTERVAL_MS = 5 * 60 * 1000
const CONCURRENT_CREATIONS = 10
const OPENINBOX_DOMAINS = [
  'anybox.lat',
  'mailflapbox.click',
  'inboxy.click',
  'changepulse.io',
]

function isValidPrefix(value: string): boolean {
  return value.length === 0 || /^[a-z0-9]{3,30}$/.test(value)
}

function makeUniquePrefix(prefix: string, batchKey: string, index: number): string {
  const suffix = `${batchKey}${index + 1}`
  const availableLength = 30 - suffix.length
  return `${prefix.slice(0, availableLength)}${suffix}`
}

function getErrorMessage(failure: unknown, fallback: string): string {
  return failure instanceof Error ? failure.message : fallback
}

function inboxIsExpired(inbox: OpenInbox): boolean {
  if (typeof inbox.isExpired === 'boolean') return inbox.isExpired
  const expiresAt = Date.parse(inbox.expiresAt)
  return Number.isFinite(expiresAt) && expiresAt <= Date.now()
}

function formatDate(
  value: string,
  locale: string,
  t: (message: string) => string,
): string {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? t('Unknown') : date.toLocaleString(locale)
}

export default function BulkInboxGeneratorPage() {
  const { language, t } = useLanguage()
  const locale = languageLocales[language]
  const [account, setAccount] = useState<OpenInboxAccount | null>(null)
  const [accountError, setAccountError] = useState('')
  const [inboxes, setInboxes] = useState<OpenInbox[]>([])
  const [total, setTotal] = useState(0)
  const [chunkOffset, setChunkOffset] = useState(0)
  const [loading, setLoading] = useState(true)
  const [listError, setListError] = useState('')
  const [quantity, setQuantity] = useState('5')
  const [prefix, setPrefix] = useState('')
  const [domain, setDomain] = useState<string>(OPENINBOX_DOMAINS[0] ?? 'anybox.lat')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [formError, setFormError] = useState('')
  const [notice, setNotice] = useState('')
  const [successCount, setSuccessCount] = useState(0)
  const [failureCount, setFailureCount] = useState(0)
  const [progress, setProgress] = useState(0)
  const [messageNotice, setMessageNotice] = useState('')
  const [messageCheckError, setMessageCheckError] = useState('')
  const [messageCheckPaused, setMessageCheckPaused] = useState(false)
  const [generationError, setGenerationError] = useState('')
  const [rateLimitReached, setRateLimitReached] = useState(false)
  const [cancelled, setCancelled] = useState(false)
  const [generating, setGenerating] = useState(false)
  const [busyInboxId, setBusyInboxId] = useState('')
  const [copyMessage, setCopyMessage] = useState('')
  const [messageVisibilityOverrides, setMessageVisibilityOverrides] = useState<
    Map<string, boolean>
  >(() => new Map())
  const generationControllerRef = useRef<AbortController | null>(null)
  const generationLockRef = useRef(false)
  const cancelRequestedRef = useRef(false)
  const listRequestIdRef = useRef(0)
  const messageCountsRef = useRef(new Map<string, number>())

  const loadInboxChunk = useCallback(async (offset: number, signal?: AbortSignal) => {
    const requestId = ++listRequestIdRef.current
    setLoading(true)
    setListError('')
    try {
      const result = await listOpenInboxes(API_PAGE_SIZE, offset, signal)
      if (requestId !== listRequestIdRef.current) return
      setInboxes(result.inboxes)
      for (const inbox of result.inboxes) {
        if (typeof inbox.emailCount === 'number') {
          messageCountsRef.current.set(inbox.id, inbox.emailCount)
        }
      }
      setTotal(result.total)
      setChunkOffset(offset)
    } catch (failure: unknown) {
      if (signal?.aborted || requestId !== listRequestIdRef.current) return
      setListError(getErrorMessage(failure, 'Unable to load OpenInbox inboxes.'))
    } finally {
      if (requestId === listRequestIdRef.current) setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (inboxes.length === 0 || messageCheckPaused) return

    let active = true
    let checking = false
    let controller: AbortController | null = null

    const checkForMessages = async () => {
      if (
        !active ||
        checking ||
        generationLockRef.current ||
        document.visibilityState !== 'visible'
      ) {
        return
      }

      checking = true
      controller = new AbortController()
      try {
        const result = await listOpenInboxes(
          API_PAGE_SIZE,
          chunkOffset,
          controller.signal,
        )
        if (!active || controller.signal.aborted) return

        const updatedInboxes = new Map(result.inboxes.map((inbox) => [inbox.id, inbox]))
        const newMessageInboxIds: string[] = []
        for (const inbox of result.inboxes) {
          if (typeof inbox.emailCount !== 'number') continue
          const previousCount = messageCountsRef.current.get(inbox.id)
          if (previousCount !== undefined && inbox.emailCount > previousCount) {
            newMessageInboxIds.push(inbox.id)
          }
          messageCountsRef.current.set(inbox.id, inbox.emailCount)
        }

        setInboxes((current) =>
          current.map((inbox) => {
            const updated = updatedInboxes.get(inbox.id)
            return updated
              ? {
                  ...inbox,
                  ...updated,
                  emailCount: updated.emailCount ?? inbox.emailCount,
                }
              : inbox
          }),
        )

        if (newMessageInboxIds.length > 0) {
          const newIds = new Set(newMessageInboxIds)
          setMessageVisibilityOverrides((current) => {
            const next = new Map(current)
            for (const inboxId of newIds) next.delete(inboxId)
            return next
          })
          setMessageNotice(
            newMessageInboxIds.length === 1
              ? 'New message received.'
              : `${newMessageInboxIds.length} inboxes received new messages.`,
          )
          setMessageCheckError('')
        }
      } catch (failure: unknown) {
        if (!active || controller.signal.aborted) return
        if (failure instanceof OpenInboxAdminError && failure.status === 429) {
          setMessageCheckPaused(true)
          setMessageCheckError('OpenInbox limit reached. Automatic checks paused.')
        } else {
          setMessageCheckError(
            getErrorMessage(failure, 'Unable to check for new messages.'),
          )
        }
      } finally {
        checking = false
      }
    }

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') void checkForMessages()
    }
    const intervalId = window.setInterval(
      () => void checkForMessages(),
      MESSAGE_CHECK_INTERVAL_MS,
    )
    document.addEventListener('visibilitychange', handleVisibilityChange)

    return () => {
      active = false
      window.clearInterval(intervalId)
      document.removeEventListener('visibilitychange', handleVisibilityChange)
      controller?.abort()
    }
  }, [chunkOffset, inboxes.length, messageCheckPaused, t])

  const loadAccount = useCallback(async (signal?: AbortSignal) => {
    setAccountError('')
    try {
      setAccount(await getOpenInboxAccount(signal))
    } catch (failure: unknown) {
      if (!signal?.aborted) {
        setAccountError(
          getErrorMessage(failure, 'Unable to load OpenInbox account information.'),
        )
      }
    }
  }, [])

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const pageChunkOffset =
    Math.floor(((safePage - 1) * PAGE_SIZE) / API_PAGE_SIZE) * API_PAGE_SIZE

  useEffect(() => {
    const controller = new AbortController()
    void Promise.resolve().then(() => {
      if (!controller.signal.aborted) {
        return loadInboxChunk(pageChunkOffset, controller.signal)
      }
    })
    return () => controller.abort()
  }, [loadInboxChunk, pageChunkOffset])

  useEffect(() => {
    const controller = new AbortController()
    void Promise.resolve().then(() => {
      if (!controller.signal.aborted) return loadAccount(controller.signal)
    })
    return () => controller.abort()
  }, [loadAccount])

  useEffect(
    () => () => {
      generationControllerRef.current?.abort()
    },
    [],
  )

  const pageInboxes = useMemo(() => {
    const start = ((safePage - 1) * PAGE_SIZE) % API_PAGE_SIZE
    const currentPage = inboxes.slice(start, start + PAGE_SIZE)
    const normalizedSearch = search.trim().toLowerCase()
    if (!normalizedSearch) return currentPage
    return currentPage.filter((inbox) =>
      inbox.email.toLowerCase().includes(normalizedSearch),
    )
  }, [inboxes, safePage, search])

  const handleGenerate = async () => {
    if (generationLockRef.current) return
    const requestedCount = Number(quantity)
    const normalizedPrefix = prefix.trim().toLowerCase()
    if (
      !Number.isInteger(requestedCount) ||
      requestedCount < 5 ||
      requestedCount > MAX_BATCH_SIZE ||
      requestedCount % 5 !== 0
    ) {
      setFormError(`Count must be 5–${MAX_BATCH_SIZE} in steps of 5.`)
      return
    }
    if (!isValidPrefix(normalizedPrefix)) {
      setFormError('Name: use 3–30 letters or numbers.')
      return
    }
    if (
      account?.maxInboxes !== null &&
      account?.maxInboxes !== undefined &&
      account.maxInboxes > 0 &&
      account.inboxCount + requestedCount > account.maxInboxes
    ) {
      setFormError(
        `Plan limit: ${Math.max(0, account.maxInboxes - account.inboxCount)} inboxes left.`,
      )
      return
    }
    if (account && account.remaining < 1) {
      setFormError('No API requests left today.')
      return
    }

    generationLockRef.current = true
    cancelRequestedRef.current = false
    const controller = new AbortController()
    generationControllerRef.current = controller
    const batchKey = crypto.randomUUID().replaceAll('-', '').slice(0, 10)
    setGenerating(true)
    setProgress(0)
    setSuccessCount(0)
    setFailureCount(0)
    setGenerationError('')
    setRateLimitReached(false)
    setCancelled(false)
    setNotice('')
    setFormError('')

    let completed = 0
    let succeeded = 0
    let failed = 0
    let wasRateLimited = false
    let stoppedEarly = false

    let nextIndex = 0
    let stopWorkers = false

    const createWorker = async () => {
      while (!stopWorkers && !cancelRequestedRef.current) {
        if (nextIndex >= requestedCount) return
        const index = nextIndex
        nextIndex += 1

        try {
          const result = await createOpenInbox(
            {
              quantity: requestedCount,
              batchIndex: index,
              prefix:
                requestedCount === 1 && normalizedPrefix
                  ? normalizedPrefix
                  : makeUniquePrefix(normalizedPrefix || 'test', batchKey, index),
            },
            controller.signal,
          )
          succeeded += 1
          setSuccessCount(succeeded)
          if (result.rateLimit.remaining === 0) {
            wasRateLimited = true
            stopWorkers = true
          }
        } catch (failure: unknown) {
          if (controller.signal.aborted || cancelRequestedRef.current) return
          failed += 1
          setFailureCount(failed)
          const message = getErrorMessage(failure, 'Inbox creation failed.')
          setGenerationError(message)
          if (failure instanceof OpenInboxAdminError && failure.status === 429) {
            wasRateLimited = true
          } else {
            stoppedEarly = true
          }
          stopWorkers = true
        } finally {
          completed += 1
          setProgress(completed)
        }
      }
    }

    await Promise.all(
      Array.from({ length: Math.min(CONCURRENT_CREATIONS, requestedCount) }, () =>
        createWorker(),
      ),
    )

    const wasCancelled = cancelRequestedRef.current
    setCancelled(wasCancelled)
    setRateLimitReached(wasRateLimited)
    setNotice(
      wasCancelled
        ? 'Cancelled. Created inboxes are kept.'
        : wasRateLimited
          ? 'Rate limit reached. Remaining inboxes were not created.'
          : stoppedEarly
            ? 'Stopped early. Check the error below.'
            : 'Done.',
    )
    setPage(1)
    await loadInboxChunk(0)
    await loadAccount()
    generationControllerRef.current = null
    generationLockRef.current = false
    setGenerating(false)
  }

  const handleCancel = () => {
    cancelRequestedRef.current = true
    generationControllerRef.current?.abort()
  }

  const handleRefreshStatus = async (inbox: OpenInbox) => {
    setBusyInboxId(inbox.id)
    setListError('')
    try {
      const updated = await getOpenInboxDetails(inbox.id)
      setInboxes((current) =>
        current.map((entry) =>
          entry.id === updated.id
            ? { ...entry, ...updated, emailCount: updated.emailCount ?? entry.emailCount }
            : entry,
        ),
      )
    } catch (failure: unknown) {
      setListError(getErrorMessage(failure, 'Unable to refresh inbox status.'))
    } finally {
      setBusyInboxId('')
    }
  }

  const handleDelete = async (inbox: OpenInbox) => {
    if (
      !window.confirm(
        t('Permanently delete {email} and its emails?', { email: inbox.email }),
      )
    ) {
      return
    }
    setBusyInboxId(inbox.id)
    setListError('')
    try {
      await deleteOpenInbox(inbox.id)
      setInboxes((current) => current.filter((entry) => entry.id !== inbox.id))
      messageCountsRef.current.delete(inbox.id)
      setMessageVisibilityOverrides((current) => {
        const next = new Map(current)
        next.delete(inbox.id)
        return next
      })
      setTotal((current) => Math.max(0, current - 1))
      setNotice(`Deleted ${inbox.email}.`)
      await loadAccount()
    } catch (failure: unknown) {
      setListError(getErrorMessage(failure, 'Unable to delete this inbox.'))
    } finally {
      setBusyInboxId('')
    }
  }

  const handleCopy = async (email: string) => {
    setCopyMessage('')
    try {
      await copyTextToClipboard(email)
      setCopyMessage(`Copied ${email}.`)
    } catch (failure: unknown) {
      setCopyMessage(getErrorMessage(failure, 'Unable to copy the email address.'))
    }
  }

  const goToPage = (nextPage: number) => {
    setPage(Math.min(totalPages, Math.max(1, nextPage)))
  }

  return (
    <main className="dashboard-shell">
      <DashboardSidebar />
      <section className="dashboard-main bulk-inbox-main">
        <header className="admin-header bulk-inbox-header">
          <div className="admin-brand">
            <div>
              <h1>{t('Email Generator')}</h1>
            </div>
          </div>
        </header>

        <section className="bulk-inbox-panel" aria-labelledby="generator-title">
          <div className="bulk-inbox-section-heading">
            <div>
              <h2 id="generator-title">{t('Create inboxes')}</h2>
            </div>
            <MailPlus className="bulk-inbox-heading-icon" size={24} aria-hidden="true" />
          </div>

          <form
            className="bulk-inbox-form"
            noValidate
            onSubmit={(event) => {
              event.preventDefault()
              void handleGenerate()
            }}
          >
            <label>
              <span>{t('Count')}</span>
              <select
                value={quantity}
                onChange={(event) => setQuantity(event.target.value)}
                disabled={generating}
              >
                {Array.from({ length: 20 }, (_, index) => (index + 1) * 5).map(
                  (count) => (
                    <option key={count} value={count}>
                      {count}
                    </option>
                  ),
                )}
              </select>
            </label>
            <label>
              <span>{t('Domain')}</span>
              <select
                value={domain}
                onChange={(event) => setDomain(event.target.value)}
                disabled={generating}
              >
                {OPENINBOX_DOMAINS.map((option) => (
                  <option key={option} value={option}>
                    @{option}
                  </option>
                ))}
              </select>
            </label>
            <label className="bulk-inbox-name-field">
              <span>{t('Username')}</span>
              <div className="bulk-inbox-email-name">
                <span aria-hidden="true">@</span>
                <input
                  type="text"
                  aria-label={t('Username')}
                  value={prefix}
                  onChange={(event) => setPrefix(event.target.value)}
                  placeholder="lenamiu"
                  minLength={3}
                  maxLength={30}
                  autoComplete="off"
                  disabled={generating}
                />
              </div>
            </label>
            <div className="bulk-inbox-form-actions">
              <button
                className="bulk-inbox-primary-button"
                type="submit"
                disabled={generating}
              >
                {generating ? (
                  <LoaderCircle
                    size={16}
                    className="bulk-inbox-spinner"
                    aria-hidden="true"
                  />
                ) : (
                  <MailPlus size={16} aria-hidden="true" />
                )}
                {generating ? t('Creating…') : t('Create')}
              </button>
              {generating && (
                <button
                  className="bulk-inbox-secondary-button"
                  type="button"
                  onClick={handleCancel}
                >
                  <X size={16} aria-hidden="true" />
                  {t('Cancel')}
                </button>
              )}
            </div>
          </form>

          {formError && (
            <p className="bulk-inbox-error" role="alert">
              {t(formError)}
            </p>
          )}

          {(generating || notice) && (
            <div className="bulk-inbox-progress" role="status" aria-live="polite">
              <div className="bulk-inbox-progress-heading">
                <strong>{generating ? `${progress} / ${quantity}` : notice}</strong>
                {cancelled && <span>{t('Stopped')}</span>}
              </div>
              <progress
                max={Math.max(1, Number(quantity) || 1)}
                value={progress}
                aria-label={t('Inbox generation progress')}
              />
              <div className="bulk-inbox-counters">
                <span>{t('Created: {count}', { count: successCount })}</span>
                <span>{t('Failed: {count}', { count: failureCount })}</span>
                {rateLimitReached && <span>{t('Provider limit reached')}</span>}
              </div>
              {generationError && (
                <p className="bulk-inbox-error" role="alert">
                  {t('Error: {error}', { error: t(generationError) })}
                </p>
              )}
            </div>
          )}
        </section>

        <section className="bulk-inbox-panel" aria-labelledby="inbox-list-title">
          <div className="bulk-inbox-section-heading">
            <div>
              <h2 id="inbox-list-title">{t('Generated inboxes')}</h2>
              <p>{t('New messages auto-check every 5 minutes.')}</p>
            </div>
            <button
              className="bulk-inbox-icon-button"
              type="button"
              aria-label={t('Refresh inbox list')}
              onClick={() => void loadInboxChunk(chunkOffset)}
              disabled={loading}
            >
              <RefreshCw size={17} aria-hidden="true" />
            </button>
          </div>

          <div className="bulk-inbox-account-summary">
            {account ? (
              <>
                <span>{t('Plan: {name}', { name: t(account.tier) })}</span>
                <span>
                  {t('Daily API requests: {remaining} remaining of {limit}', {
                    remaining: account.remaining,
                    limit: account.dailyLimit,
                  })}
                </span>
                <span>
                  {t('Active inboxes: {count}', {
                    count:
                      account.maxInboxes && account.maxInboxes > 0
                        ? `${account.inboxCount} / ${account.maxInboxes}`
                        : account.inboxCount,
                  })}
                </span>
              </>
            ) : (
              <span>{t(accountError || 'Loading OpenInbox account limits…')}</span>
            )}
          </div>
          {accountError && (
            <p className="bulk-inbox-error" role="alert">
              {t(accountError)}
            </p>
          )}

          <label className="bulk-inbox-search">
            <Search size={16} aria-hidden="true" />
            <span className="sr-only">{t('Search this page of inboxes')}</span>
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={t('Search inboxes')}
            />
          </label>

          {listError && (
            <p className="bulk-inbox-error" role="alert">
              {t(listError)}
            </p>
          )}
          {copyMessage && (
            <p className="bulk-inbox-copy-message" role="status">
              {t(copyMessage)}
            </p>
          )}
          {messageNotice && (
            <p className="bulk-inbox-copy-message" role="status">
              {t(messageNotice)}
            </p>
          )}
          {messageCheckError && (
            <p className="bulk-inbox-error" role="alert">
              {t(messageCheckError)}
            </p>
          )}

          <div className="bulk-inbox-table-scroll">
            <table className="bulk-inbox-table">
              <thead>
                <tr>
                  <th scope="col">{t('Email Address')}</th>
                  <th scope="col">{t('Creation Date')}</th>
                  <th scope="col">{t('Provider Status')}</th>
                  <th scope="col">{t('Actions')}</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={4}>{t('Loading inboxes…')}</td>
                  </tr>
                ) : pageInboxes.length === 0 ? (
                  <tr>
                    <td colSpan={4}>
                      {search
                        ? t('No inboxes match your search on this page.')
                        : t('No inboxes have been created yet.')}
                    </td>
                  </tr>
                ) : (
                  pageInboxes.map((inbox) => {
                    const expired = inboxIsExpired(inbox)
                    const isBusy = busyInboxId === inbox.id
                    const messagesOpen =
                      messageVisibilityOverrides.get(inbox.id) ??
                      (inbox.emailCount ?? 0) > 0
                    return (
                      <Fragment key={inbox.id}>
                        <tr>
                          <td data-label={t('Email Address')}>{inbox.email}</td>
                          <td data-label={t('Creation Date')}>
                            {formatDate(inbox.createdAt, locale, t)}
                          </td>
                          <td data-label={t('Provider Status')}>
                            <span
                              className={
                                expired
                                  ? 'bulk-inbox-status is-expired'
                                  : 'bulk-inbox-status is-active'
                              }
                            >
                              {t(expired ? 'Expired' : 'Active')}
                            </span>
                          </td>
                          <td data-label={t('Actions')}>
                            <div className="bulk-inbox-row-actions">
                              <button
                                className="bulk-inbox-icon-button"
                                type="button"
                                aria-label={t('Copy {email}', { email: inbox.email })}
                                onClick={() => void handleCopy(inbox.email)}
                              >
                                <Clipboard size={15} aria-hidden="true" />
                              </button>
                              <button
                                className="bulk-inbox-icon-button"
                                type="button"
                                aria-label={
                                  messagesOpen
                                    ? t('Hide messages for {email}', {
                                        email: inbox.email,
                                      })
                                    : t('View messages for {email}', {
                                        email: inbox.email,
                                      })
                                }
                                aria-expanded={messagesOpen}
                                aria-controls={
                                  messagesOpen
                                    ? `openinbox-messages-${inbox.id}`
                                    : undefined
                                }
                                onClick={() => {
                                  setMessageVisibilityOverrides((current) =>
                                    new Map(current).set(inbox.id, !messagesOpen),
                                  )
                                }}
                              >
                                <Inbox size={15} aria-hidden="true" />
                              </button>
                              <button
                                className="bulk-inbox-icon-button"
                                type="button"
                                aria-label={t('Refresh status for {email}', {
                                  email: inbox.email,
                                })}
                                onClick={() => void handleRefreshStatus(inbox)}
                                disabled={isBusy}
                              >
                                <RefreshCw size={15} aria-hidden="true" />
                              </button>
                              <button
                                className="bulk-inbox-icon-button is-danger"
                                type="button"
                                aria-label={t('Delete {email}', { email: inbox.email })}
                                onClick={() => void handleDelete(inbox)}
                                disabled={isBusy}
                              >
                                {isBusy ? (
                                  <LoaderCircle
                                    size={15}
                                    className="bulk-inbox-spinner"
                                  />
                                ) : (
                                  <Trash2 size={15} aria-hidden="true" />
                                )}
                              </button>
                            </div>
                          </td>
                        </tr>
                        {messagesOpen && (
                          <tr>
                            <td colSpan={4} className="bulk-inbox-message-cell">
                              <OpenInboxMessages
                                key={`${inbox.id}-${inbox.emailCount ?? 0}`}
                                inbox={inbox}
                              />
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>

          <footer className="bulk-inbox-pagination">
            <span>
              {total === 0
                ? t('0 inboxes')
                : t('{start}–{end} of {count}', {
                    start: (safePage - 1) * PAGE_SIZE + 1,
                    end: Math.min(safePage * PAGE_SIZE, total),
                    count: total,
                  })}
            </span>
            <div>
              <button
                className="bulk-inbox-secondary-button"
                type="button"
                onClick={() => goToPage(safePage - 1)}
                disabled={safePage <= 1 || loading}
              >
                {t('Previous')}
              </button>
              <span>
                {t('Page {page} of {total}', { page: safePage, total: totalPages })}
              </span>
              <button
                className="bulk-inbox-secondary-button"
                type="button"
                onClick={() => goToPage(safePage + 1)}
                disabled={safePage >= totalPages || loading}
              >
                {t('Next')}
              </button>
            </div>
          </footer>

          {account?.resetsAt && (
            <p className="bulk-inbox-footnote">
              {t('Provider-reported rate limit resets {date}.', {
                date: formatDate(account.resetsAt, locale, t),
              })}
            </p>
          )}
        </section>
      </section>
    </main>
  )
}

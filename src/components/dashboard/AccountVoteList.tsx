import { useEffect, useRef, useState } from 'react'
import type { FormEvent, KeyboardEvent } from 'react'
import {
  BadgeCheck,
  Check,
  ChevronDown,
  ChevronUp,
  CircleAlert,
  KeyRound,
  Search,
  ShieldQuestion,
  X,
} from 'lucide-react'
import type {
  AccountPlatform,
  AccountRemovalReason,
  VotingAccountListItem,
} from '../../types/dashboard'
import { accountRemovalReasons } from '../../types/dashboard'
import { useLanguage } from '../../contexts/LanguageContext'

interface AccountVoteListProps {
  title: string
  totalCount: number
  platform: AccountPlatform
  accounts: VotingAccountListItem[]
  emptyMessage?: string
  emailCharacterLimit?: number
  searchTerm?: string
  onSearchChange?: (searchTerm: string) => void
  onCopyEmail: (email: string) => Promise<boolean>
  onMarkVoted: (id: string) => void
  onRemoveAccount: (id: string, reason: AccountRemovalReason) => Promise<boolean>
}

export default function AccountVoteList({
  title,
  totalCount,
  platform,
  accounts,
  emptyMessage,
  emailCharacterLimit,
  searchTerm = '',
  onSearchChange,
  onCopyEmail,
  onMarkVoted,
  onRemoveAccount,
}: AccountVoteListProps) {
  const { t } = useLanguage()
  const [copiedEmail, setCopiedEmail] = useState('')
  const [accountToRemove, setAccountToRemove] = useState<VotingAccountListItem | null>(
    null,
  )
  const [removalReason, setRemovalReason] = useState<AccountRemovalReason | ''>('')
  const [reasonMenuOpen, setReasonMenuOpen] = useState(false)
  const [removingAccount, setRemovingAccount] = useState(false)
  const copyFeedbackTimeout = useRef<number | null>(null)
  const listSectionRef = useRef<HTMLElement>(null)
  const reasonSelectRef = useRef<HTMLButtonElement>(null)
  const removalDialogRef = useRef<HTMLDivElement>(null)
  const removalTriggerRef = useRef<HTMLButtonElement | null>(null)
  const dialogWasOpenRef = useRef(false)

  useEffect(
    () => () => {
      if (copyFeedbackTimeout.current !== null) {
        window.clearTimeout(copyFeedbackTimeout.current)
      }
    },
    [],
  )

  useEffect(() => {
    if (accountToRemove) {
      dialogWasOpenRef.current = true
      reasonSelectRef.current?.focus()
      return
    }

    if (!dialogWasOpenRef.current) return
    dialogWasOpenRef.current = false
    window.requestAnimationFrame(() => {
      if (removalTriggerRef.current?.isConnected) {
        removalTriggerRef.current.focus()
      } else {
        listSectionRef.current?.focus()
      }
    })
  }, [accountToRemove])

  const closeRemovalDialog = () => {
    if (removingAccount) return
    setRemovalReason('')
    setReasonMenuOpen(false)
    setAccountToRemove(null)
  }

  const submitRemoval = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!accountToRemove || !removalReason || removingAccount) return

    setRemovingAccount(true)
    try {
      if (await onRemoveAccount(accountToRemove.id, removalReason)) {
        setRemovalReason('')
        setReasonMenuOpen(false)
        setAccountToRemove(null)
      }
    } finally {
      setRemovingAccount(false)
    }
  }

  const handleRemovalDialogKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault()
      closeRemovalDialog()
      return
    }
    if (event.key !== 'Tab') return

    const focusableElements = removalDialogRef.current?.querySelectorAll<HTMLElement>(
      'button:not([disabled])',
    )
    if (!focusableElements?.length) return
    const first = focusableElements[0]
    const last = focusableElements[focusableElements.length - 1]
    if (!first || !last) return

    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault()
      last.focus()
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault()
      first.focus()
    }
  }

  const handleReasonTriggerKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === 'ArrowDown' && reasonMenuOpen) {
      event.preventDefault()
      removalDialogRef.current
        ?.querySelector<HTMLButtonElement>('[role="option"]')
        ?.focus()
    } else if (event.key === 'Escape' && reasonMenuOpen) {
      event.preventDefault()
      event.stopPropagation()
      setReasonMenuOpen(false)
    }
  }

  const handleReasonOptionKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    const options =
      event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>(
        '[role="option"]',
      )
    const currentIndex = Array.from(options ?? []).indexOf(event.currentTarget)

    if (
      event.key === 'ArrowDown' ||
      event.key === 'ArrowUp' ||
      event.key === 'Home' ||
      event.key === 'End'
    ) {
      event.preventDefault()
      const lastIndex = (options?.length ?? 0) - 1
      const nextIndex =
        event.key === 'Home'
          ? 0
          : event.key === 'End'
            ? lastIndex
            : event.key === 'ArrowDown'
              ? (currentIndex + 1) % (lastIndex + 1)
              : (currentIndex - 1 + lastIndex + 1) % (lastIndex + 1)
      options?.[nextIndex]?.focus()
    } else if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      setReasonMenuOpen(false)
      reasonSelectRef.current?.focus()
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      event.currentTarget.click()
    }
  }

  const copyEmail = async (email: string) => {
    if (copyFeedbackTimeout.current !== null) {
      window.clearTimeout(copyFeedbackTimeout.current)
      copyFeedbackTimeout.current = null
    }
    setCopiedEmail('')
    if (await onCopyEmail(email)) {
      setCopiedEmail(email)
      copyFeedbackTimeout.current = window.setTimeout(() => {
        setCopiedEmail((current) => (current === email ? '' : current))
        copyFeedbackTimeout.current = null
      }, 1000)
    }
  }

  const displayEmail = (email: string) => {
    if (emailCharacterLimit === undefined || email.length <= emailCharacterLimit) {
      return email
    }
    return `${email.slice(0, emailCharacterLimit - 1)}…`
  }

  const platformLogoSrc =
    platform === 'tbo' ? '/images/mascots/tbo_logo.jpg' : '/images/mascots/line_logo.jpg'

  return (
    <>
      <section
        ref={listSectionRef}
        tabIndex={-1}
        className={`account-list account-list--${platform}`}
        aria-labelledby={`${platform}-heading`}
      >
        <div className="account-list-heading">
          <h2 id={`${platform}-heading`}>
            {t(title)} ({totalCount})
          </h2>
          {onSearchChange && (
            <label className="account-list-search">
              <Search size={14} aria-hidden="true" />
              <input
                type="search"
                inputMode="search"
                aria-label={t('Search {platform} email addresses', {
                  platform: platform.toUpperCase(),
                })}
                placeholder={t('Search {platform} email...', {
                  platform: platform.toUpperCase(),
                })}
                value={searchTerm}
                onChange={(event) => onSearchChange(event.currentTarget.value)}
              />
            </label>
          )}
        </div>
        <div className={`account-table-wrap${accounts.length === 0 ? ' is-empty' : ''}`}>
          <table className="account-table">
            <caption className="sr-only">
              {t('{title} account voting', { title })}
            </caption>
            <thead>
              <tr>
                <th scope="col">{t('Email Address')}</th>
                <th scope="col">
                  {t(platform === 'tbo' ? 'TBO Voting' : 'LINE Voting')}
                </th>
              </tr>
            </thead>
            <tbody>
              {accounts.map((account) => (
                <tr key={account.id}>
                  <td>
                    <div className="email-cell">
                      <img
                        className="platform-logo"
                        src={platformLogoSrc}
                        alt=""
                        aria-hidden="true"
                      />
                      <span
                        className="email-address"
                        aria-label={account.email}
                        title={account.email}
                      >
                        {displayEmail(account.email)}
                      </span>
                      <div className="copy-control">
                        <button
                          className="copy-button"
                          type="button"
                          aria-label={t('Copy email address {email}', {
                            email: account.email,
                          })}
                          title={t('Copy email address')}
                          onClick={() => void copyEmail(account.email)}
                        >
                          <svg
                            aria-hidden="true"
                            viewBox="0 0 24 24"
                            width="16"
                            height="16"
                          >
                            <rect x="8" y="8" width="10" height="10" rx="2" />
                            <path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" />
                          </svg>
                        </button>
                        {copiedEmail === account.email && (
                          <span className="copy-feedback" role="status">
                            {t('Copied')}
                          </span>
                        )}
                      </div>
                    </div>
                  </td>
                  <td>
                    {account.vote_completed ? (
                      <span className="vote-status is-completed">
                        <Check size={13} aria-hidden="true" /> {t('Completed')}
                      </span>
                    ) : (
                      <div className="vote-actions">
                        <button
                          className="vote-status-button"
                          type="button"
                          aria-label={t('Mark {title} vote complete for {email}', {
                            title: t(title),
                            email: account.email,
                          })}
                          onClick={() => onMarkVoted(account.id)}
                        >
                          {t('Not Voted')}
                        </button>
                        {platform === 'line' && account.review_status === 'active' && (
                          <button
                            className="account-remove-button"
                            type="button"
                            aria-label={t('Remove {title} account {email}', {
                              title: t(title),
                              email: account.email,
                            })}
                            onClick={(event) => {
                              removalTriggerRef.current = event.currentTarget
                              setRemovalReason('')
                              setReasonMenuOpen(true)
                              setAccountToRemove(account)
                            }}
                          >
                            {t('Remove')}
                          </button>
                        )}
                      </div>
                    )}
                  </td>
                </tr>
              ))}
              {accounts.length === 0 && (
                <tr>
                  <td colSpan={2}>
                    <span className="account-table-empty-state">
                      {t(emptyMessage ?? 'No active accounts for this platform.')}
                    </span>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {accountToRemove && (
        <div className="account-removal-backdrop">
          <div
            ref={removalDialogRef}
            className={`account-removal-dialog account-removal-dialog--${platform}`}
            role="dialog"
            aria-modal="true"
            aria-labelledby="account-removal-title"
            aria-describedby="account-removal-description"
            onKeyDown={handleRemovalDialogKeyDown}
          >
            <div className="account-removal-header">
              <img
                className={`account-removal-platform-icon account-removal-platform-icon--${platform}`}
                src={platformLogoSrc}
                alt=""
                aria-hidden="true"
              />
              <h2 id="account-removal-title">
                {t('Remove {platform} account?', {
                  platform: platform === 'tbo' ? 'TBO' : 'LINE',
                })}
              </h2>
              <button
                className="account-removal-close"
                type="button"
                aria-label={t('Close removal dialog')}
                disabled={removingAccount}
                onClick={closeRemovalDialog}
              >
                <X size={14} aria-hidden="true" />
              </button>
            </div>
            <p id="account-removal-description">
              {t('Select a reason to remove {email}.', {
                email: accountToRemove.email,
              })}
            </p>
            <form onSubmit={(event) => void submitRemoval(event)}>
              <button
                ref={reasonSelectRef}
                className="account-removal-reason-trigger"
                type="button"
                aria-label={t(
                  accountRemovalReasons[platform].find(
                    ({ value }) => value === removalReason,
                  )?.label ?? 'Select a reason',
                )}
                aria-haspopup="listbox"
                aria-expanded={reasonMenuOpen}
                aria-controls="account-removal-reasons"
                disabled={removingAccount}
                onClick={() => setReasonMenuOpen((isOpen) => !isOpen)}
                onKeyDown={handleReasonTriggerKeyDown}
              >
                <span>
                  {accountRemovalReasons[platform].find(
                    ({ value }) => value === removalReason,
                  )?.label ?? t('Select a reason')}
                </span>
                {reasonMenuOpen ? (
                  <ChevronUp size={16} aria-hidden="true" />
                ) : (
                  <ChevronDown size={16} aria-hidden="true" />
                )}
              </button>
              {reasonMenuOpen && (
                <div
                  className="account-removal-reason-options"
                  id="account-removal-reasons"
                  role="listbox"
                  aria-label={t('Removal reasons')}
                >
                  {accountRemovalReasons[platform].map(({ value, label }) => {
                    const ReasonIcon =
                      value === 'wrong_password'
                        ? KeyRound
                        : value === 'already_voted'
                          ? BadgeCheck
                          : value === 'error_account'
                            ? CircleAlert
                            : ShieldQuestion

                    return (
                      <button
                        key={value}
                        className="account-removal-reason-option"
                        type="button"
                        role="option"
                        aria-selected={removalReason === value}
                        disabled={removingAccount}
                        onClick={() => {
                          setRemovalReason(value)
                          setReasonMenuOpen(false)
                          reasonSelectRef.current?.focus()
                        }}
                        onKeyDown={handleReasonOptionKeyDown}
                      >
                        <ReasonIcon
                          className="account-removal-reason-icon"
                          size={14}
                          aria-hidden="true"
                        />
                        <span>{t(label)}</span>
                      </button>
                    )
                  })}
                </div>
              )}
              <div className="account-removal-actions">
                <button
                  type="button"
                  className="account-removal-cancel"
                  disabled={removingAccount}
                  onClick={closeRemovalDialog}
                >
                  {t('Cancel')}
                </button>
                <button
                  type="submit"
                  className="account-removal-submit"
                  disabled={!removalReason || removingAccount}
                >
                  {removingAccount ? t('Removing…') : t('Remove')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  )
}

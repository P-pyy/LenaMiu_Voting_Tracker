import { useEffect, useRef, useState } from 'react'
import type { FormEvent, KeyboardEvent } from 'react'
import { Check } from 'lucide-react'
import type {
  AccountPlatform,
  AccountRemovalReason,
  VotingAccount,
} from '../../types/dashboard'
import { accountRemovalReasons } from '../../types/dashboard'

interface AccountVoteListProps {
  title: string
  totalCount: number
  platform: AccountPlatform
  accounts: VotingAccount[]
  emptyMessage?: string
  emailCharacterLimit?: number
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
  onCopyEmail,
  onMarkVoted,
  onRemoveAccount,
}: AccountVoteListProps) {
  const [copiedEmail, setCopiedEmail] = useState('')
  const [accountToRemove, setAccountToRemove] = useState<VotingAccount | null>(null)
  const [removalReason, setRemovalReason] = useState<AccountRemovalReason | ''>('')
  const [removingAccount, setRemovingAccount] = useState(false)
  const copyFeedbackTimeout = useRef<number | null>(null)
  const listSectionRef = useRef<HTMLElement>(null)
  const reasonSelectRef = useRef<HTMLSelectElement>(null)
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
    setAccountToRemove(null)
  }

  const submitRemoval = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!accountToRemove || !removalReason || removingAccount) return

    setRemovingAccount(true)
    try {
      if (await onRemoveAccount(accountToRemove.id, removalReason)) {
        setRemovalReason('')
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
      'button:not([disabled]), select:not([disabled])',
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

  return (
    <>
      <section
        ref={listSectionRef}
        tabIndex={-1}
        className={`account-list account-list--${platform}`}
        aria-labelledby={`${platform}-heading`}
      >
        <h2 id={`${platform}-heading`}>
          {title} ({totalCount})
        </h2>
        <div className="account-table-wrap">
          <table className="account-table">
            <caption className="sr-only">{title} account voting</caption>
            <thead>
              <tr>
                <th scope="col">Email Address</th>
                <th scope="col">{platform === 'tbo' ? 'TBO Voting' : 'LINE Voting'}</th>
              </tr>
            </thead>
            <tbody>
              {accounts.map((account) => (
                <tr key={account.id}>
                  <td>
                    <div className="email-cell">
                      <img
                        className="platform-logo"
                        src={
                          platform === 'tbo'
                            ? '/images/mascots/tbo_logo.jpg'
                            : '/images/mascots/line_logo.jpg'
                        }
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
                          aria-label={`Copy email address ${account.email}`}
                          title="Copy email address"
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
                            Copied
                          </span>
                        )}
                      </div>
                    </div>
                  </td>
                  <td>
                    {account.vote_completed ? (
                      <span className="vote-status is-completed">
                        <Check size={13} aria-hidden="true" /> Completed
                      </span>
                    ) : (
                      <div className="vote-actions">
                        <button
                          className="vote-status-button"
                          type="button"
                          aria-label={`Mark ${title} vote complete for ${account.email}`}
                          onClick={() => onMarkVoted(account.id)}
                        >
                          Not Voted
                        </button>
                        {account.review_status === 'active' && (
                          <button
                            className="account-remove-button"
                            type="button"
                            aria-label={`Remove ${title} account ${account.email}`}
                            onClick={(event) => {
                              removalTriggerRef.current = event.currentTarget
                              setRemovalReason('')
                              setAccountToRemove(account)
                            }}
                          >
                            Remove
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
                    {emptyMessage ?? 'No active accounts for this platform.'}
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
            className="account-removal-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="account-removal-title"
            aria-describedby="account-removal-description"
            onKeyDown={handleRemovalDialogKeyDown}
          >
            <h2 id="account-removal-title">Remove {title} account?</h2>
            <p id="account-removal-description">
              Remove <strong>{accountToRemove.email}</strong> from the available account
              list. Choose a reason to continue.
            </p>
            <form onSubmit={(event) => void submitRemoval(event)}>
              <label htmlFor="account-removal-reason">Reason</label>
              <select
                ref={reasonSelectRef}
                id="account-removal-reason"
                required
                value={removalReason}
                onChange={(event) => {
                  const selectedReason = accountRemovalReasons[platform].find(
                    ({ value }) => value === event.currentTarget.value,
                  )
                  setRemovalReason(selectedReason?.value ?? '')
                }}
              >
                <option value="" disabled>
                  Select a reason
                </option>
                {accountRemovalReasons[platform].map(({ value, label }) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
              <div className="account-removal-actions">
                <button
                  type="button"
                  className="account-removal-cancel"
                  disabled={removingAccount}
                  onClick={closeRemovalDialog}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="account-removal-submit"
                  disabled={!removalReason || removingAccount}
                >
                  {removingAccount ? 'Removing…' : 'Remove account'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  )
}

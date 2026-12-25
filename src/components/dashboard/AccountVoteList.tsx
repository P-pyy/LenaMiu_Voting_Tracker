import { useEffect, useRef, useState } from 'react'
import { Check } from 'lucide-react'
import type { AccountPlatform, VotingAccount } from '../../types/dashboard'

interface AccountVoteListProps {
  title: string
  totalCount: number
  platform: AccountPlatform
  accounts: VotingAccount[]
  emptyMessage?: string
  emailCharacterLimit?: number
  onCopyEmail: (email: string) => Promise<boolean>
  onMarkVoted: (id: string) => void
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
}: AccountVoteListProps) {
  const [copiedEmail, setCopiedEmail] = useState('')
  const copyFeedbackTimeout = useRef<number | null>(null)

  useEffect(
    () => () => {
      if (copyFeedbackTimeout.current !== null) {
        window.clearTimeout(copyFeedbackTimeout.current)
      }
    },
    [],
  )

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
    <section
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
                    <button
                      className="vote-status-button"
                      type="button"
                      aria-label={`Mark ${title} vote complete for ${account.email}`}
                      onClick={() => onMarkVoted(account.id)}
                    >
                      Not Voted
                    </button>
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
  )
}

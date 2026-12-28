import { useEffect, useState } from 'react'
import { Eye, EyeOff, Users } from 'lucide-react'
import {
  listPendingVoterRegistrations,
  removePendingVoterRegistration,
  subscribeToPendingVoterRegistrationChanges,
  verifyVoterRegistration,
} from '../../services/voterRegistrations'
import type { VoterRegistrationRealtimeStatus } from '../../services/voterRegistrations'
import type { PendingVoterRegistration } from '../../types/dashboard'
import { languageLocales, useLanguage } from '../../contexts/LanguageContext'

export default function PendingMemberApprovals() {
  const { language, t } = useLanguage()
  const [registrations, setRegistrations] = useState<PendingVoterRegistration[]>([])
  const [registrationNow, setRegistrationNow] = useState(() => Date.now())
  const [passwords, setPasswords] = useState<Record<string, string>>({})
  const [visiblePasswords, setVisiblePasswords] = useState<Record<string, boolean>>({})
  const [loading, setLoading] = useState(true)
  const [verifyingId, setVerifyingId] = useState<string | null>(null)
  const [removingId, setRemovingId] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [realtimeError, setRealtimeError] = useState('')
  const [statusMessage, setStatusMessage] = useState('')

  useEffect(() => {
    const interval = window.setInterval(() => setRegistrationNow(Date.now()), 60_000)
    return () => window.clearInterval(interval)
  }, [])

  useEffect(() => {
    let mounted = true
    let requestId = 0
    const refresh = async () => {
      const currentRequestId = ++requestId
      try {
        const result = await listPendingVoterRegistrations()
        if (!mounted || currentRequestId !== requestId) return
        setRegistrations(result)
        setError('')
      } catch (loadFailure: unknown) {
        if (!mounted || currentRequestId !== requestId) return
        setError(
          loadFailure instanceof Error
            ? loadFailure.message
            : 'Unable to load voter registrations.',
        )
      } finally {
        if (mounted && currentRequestId === requestId) setLoading(false)
      }
    }
    void refresh()

    const unsubscribe = subscribeToPendingVoterRegistrationChanges(
      () => void refresh(),
      (status: VoterRegistrationRealtimeStatus, connectionError) => {
        if (!mounted) return
        setRealtimeError(
          status === 'disconnected'
            ? (connectionError?.message ?? 'Connection failed.')
            : '',
        )
        if (status === 'reconnected') void refresh()
      },
    )

    return () => {
      mounted = false
      unsubscribe()
    }
  }, [])

  const verify = async (registration: PendingVoterRegistration) => {
    setError('')
    setStatusMessage('')
    const password = passwords[registration.id] ?? ''
    if (password.trim().length < 12) {
      setError('Enter a password with at least 12 characters.')
      return
    }

    setVerifyingId(registration.id)
    try {
      await verifyVoterRegistration(registration.id, password)
      setRegistrations((current) =>
        current.filter((entry) => entry.id !== registration.id),
      )
      setPasswords((current) => {
        const next = { ...current }
        delete next[registration.id]
        return next
      })
      setVisiblePasswords((current) => {
        const next = { ...current }
        delete next[registration.id]
        return next
      })
      setStatusMessage(
        `@${registration.x_username} is verified. Send the password privately.`,
      )
    } catch (verifyFailure: unknown) {
      setError(
        verifyFailure instanceof Error
          ? verifyFailure.message
          : 'Unable to verify this voter registration.',
      )
    } finally {
      setVerifyingId(null)
    }
  }

  const removeRegistration = async (registration: PendingVoterRegistration) => {
    if (
      !window.confirm(
        t("Remove @{username}'s pending registration? This cannot be undone.", {
          username: registration.x_username,
        }),
      )
    ) {
      return
    }

    setError('')
    setStatusMessage('')
    setRemovingId(registration.id)
    try {
      await removePendingVoterRegistration(registration.id)
      setRegistrations((current) =>
        current.filter((entry) => entry.id !== registration.id),
      )
      setPasswords((current) => {
        const next = { ...current }
        delete next[registration.id]
        return next
      })
      setVisiblePasswords((current) => {
        const next = { ...current }
        delete next[registration.id]
        return next
      })
      setStatusMessage(`Removed @${registration.x_username}'s pending registration.`)
    } catch (removeFailure: unknown) {
      setError(
        removeFailure instanceof Error
          ? removeFailure.message
          : 'Unable to remove this voter registration.',
      )
    } finally {
      setRemovingId(null)
    }
  }

  return (
    <section className="pending-members-panel" aria-labelledby="pending-members-title">
      <div className="pending-members-heading">
        <div>
          <h2 id="pending-members-title">
            <Users size={18} aria-hidden="true" />
            {t('Voter Registrations')}
          </h2>
        </div>
      </div>

      {error && (
        <p className="admin-form-error" role="alert">
          {t(error)}
        </p>
      )}
      {realtimeError && (
        <p className="admin-form-error" role="alert">
          {t('Live registration updates are unavailable: {error}', {
            error: t(realtimeError),
          })}
        </p>
      )}
      {statusMessage && <p role="status">{t(statusMessage)}</p>}
      {loading && <p role="status">{t('Loading voter registrations…')}</p>}
      {!loading && !error && registrations.length === 0 && (
        <p className="pending-members-empty">
          {t('No voter registrations need approval.')}
        </p>
      )}
      {!loading && registrations.length > 0 && (
        <div
          className="pending-members-scroll"
          role="region"
          aria-label={t('Pending voter registrations')}
          tabIndex={0}
        >
          <ul className="pending-members-list">
            {registrations.map((registration) => {
              const elapsedMinutes = Math.max(
                0,
                Math.floor(
                  (registrationNow - new Date(registration.created_at).getTime()) /
                    60_000,
                ),
              )
              const elapsedHours = Math.floor(elapsedMinutes / 60)
              const elapsedDays = Math.floor(elapsedHours / 24)
              const relativeTime = new Intl.RelativeTimeFormat(
                languageLocales[language],
                { numeric: 'auto' },
              )
              const registrationAge =
                elapsedMinutes < 1
                  ? t('just now')
                  : elapsedMinutes < 60
                    ? relativeTime.format(-elapsedMinutes, 'minute')
                    : elapsedHours < 24
                      ? relativeTime.format(-elapsedHours, 'hour')
                      : relativeTime.format(-elapsedDays, 'day')

              return (
                <li key={registration.id}>
                  <div className="pending-member-identity">
                    <div className="pending-member-name">
                      <strong>@{registration.x_username}</strong>
                      <time
                        className="pending-member-registration-age"
                        dateTime={registration.created_at}
                        title={new Date(registration.created_at).toLocaleString(
                          languageLocales[language],
                        )}
                      >
                        {registrationAge}
                      </time>
                    </div>
                    <span>
                      {t('Gumberbear: {answer}', {
                        answer: registration.gumberbear_answer,
                      })}
                    </span>
                  </div>
                  <form
                    className="pending-member-verify-form"
                    noValidate
                    onSubmit={(event) => {
                      event.preventDefault()
                      void verify(registration)
                    }}
                  >
                    <label
                      className="sr-only"
                      htmlFor={`voter-password-${registration.id}`}
                    >
                      {t('Password for @{username}', {
                        username: registration.x_username,
                      })}
                    </label>
                    <div className="pending-member-password-field">
                      <input
                        id={`voter-password-${registration.id}`}
                        type={visiblePasswords[registration.id] ? 'text' : 'password'}
                        autoComplete="new-password"
                        required
                        minLength={12}
                        maxLength={72}
                        placeholder={t('Set voter password')}
                        value={passwords[registration.id] ?? ''}
                        onChange={(event) =>
                          setPasswords((current) => ({
                            ...current,
                            [registration.id]: event.target.value,
                          }))
                        }
                      />
                      <button
                        className="pending-member-password-toggle"
                        type="button"
                        aria-label={t(
                          visiblePasswords[registration.id]
                            ? 'Hide password for @{username}'
                            : 'Show password for @{username}',
                          { username: registration.x_username },
                        )}
                        aria-pressed={Boolean(visiblePasswords[registration.id])}
                        onClick={() =>
                          setVisiblePasswords((current) => ({
                            ...current,
                            [registration.id]: !current[registration.id],
                          }))
                        }
                      >
                        {visiblePasswords[registration.id] ? (
                          <EyeOff size={16} aria-hidden="true" />
                        ) : (
                          <Eye size={16} aria-hidden="true" />
                        )}
                      </button>
                    </div>
                    <button
                      className="pending-member-approve"
                      type="submit"
                      disabled={verifyingId !== null || removingId !== null}
                    >
                      {verifyingId === registration.id
                        ? t('Creating account…')
                        : t('Create account')}
                    </button>
                    <button
                      className="pending-member-remove"
                      type="button"
                      disabled={verifyingId !== null || removingId !== null}
                      aria-label={t(
                        removingId === registration.id
                          ? 'Removing @{username}'
                          : 'Remove @{username}',
                        { username: registration.x_username },
                      )}
                      onClick={() => void removeRegistration(registration)}
                    >
                      {removingId === registration.id ? t('Removing…') : t('Remove')}
                    </button>
                  </form>
                </li>
              )
            })}
          </ul>
        </div>
      )}
    </section>
  )
}

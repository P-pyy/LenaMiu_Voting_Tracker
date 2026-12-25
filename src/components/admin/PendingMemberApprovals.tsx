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

export default function PendingMemberApprovals() {
  const [registrations, setRegistrations] = useState<PendingVoterRegistration[]>([])
  const [passwords, setPasswords] = useState<Record<string, string>>({})
  const [visiblePasswords, setVisiblePasswords] = useState<Record<string, boolean>>({})
  const [loading, setLoading] = useState(true)
  const [verifyingId, setVerifyingId] = useState<string | null>(null)
  const [removingId, setRemovingId] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [realtimeError, setRealtimeError] = useState('')
  const [statusMessage, setStatusMessage] = useState('')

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
        if (status === 'connected') void refresh()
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
        `Remove @${registration.x_username}'s pending registration? This cannot be undone.`,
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
            Voter Registrations
          </h2>
          <p>
            Review each answer, set a password, and verify to create an approved voter
            account. Send the password privately.
          </p>
        </div>
      </div>

      {error && (
        <p className="admin-form-error" role="alert">
          {error}
        </p>
      )}
      {realtimeError && (
        <p className="admin-form-error" role="alert">
          Live registration updates are unavailable: {realtimeError}
        </p>
      )}
      {statusMessage && <p role="status">{statusMessage}</p>}
      {loading && <p role="status">Loading voter registrations…</p>}
      {!loading && !error && registrations.length === 0 && (
        <p className="pending-members-empty">No voter registrations need approval.</p>
      )}
      {!loading && registrations.length > 0 && (
        <ul className="pending-members-list">
          {registrations.map((registration) => (
            <li key={registration.id}>
              <div>
                <strong>@{registration.x_username}</strong>
                <span>Gumberbear: {registration.gumberbear_answer}</span>
              </div>
              <form
                className="pending-member-verify-form"
                noValidate
                onSubmit={(event) => {
                  event.preventDefault()
                  void verify(registration)
                }}
              >
                <label className="sr-only" htmlFor={`voter-password-${registration.id}`}>
                  Password for @{registration.x_username}
                </label>
                <div className="pending-member-password-field">
                  <input
                    id={`voter-password-${registration.id}`}
                    type={visiblePasswords[registration.id] ? 'text' : 'password'}
                    autoComplete="new-password"
                    required
                    minLength={12}
                    maxLength={72}
                    placeholder="Set voter password"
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
                    aria-label={`${visiblePasswords[registration.id] ? 'Hide' : 'Show'} password for @${registration.x_username}`}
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
                    ? 'Creating account…'
                    : 'Create account'}
                </button>
                <button
                  className="pending-member-remove"
                  type="button"
                  disabled={verifyingId !== null || removingId !== null}
                  aria-label={`${removingId === registration.id ? 'Removing' : 'Remove'} @${registration.x_username}`}
                  onClick={() => void removeRegistration(registration)}
                >
                  {removingId === registration.id ? 'Removing…' : 'Remove'}
                </button>
              </form>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

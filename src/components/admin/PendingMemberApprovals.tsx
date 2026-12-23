import { useEffect, useState } from 'react'
import { Check, Users } from 'lucide-react'
import {
  listPendingVoterRegistrations,
  subscribeToPendingVoterRegistrationChanges,
  verifyVoterRegistration,
} from '../../services/voterRegistrations'
import type { VoterRegistrationRealtimeStatus } from '../../services/voterRegistrations'
import type { PendingVoterRegistration } from '../../types/dashboard'

export default function PendingMemberApprovals() {
  const [registrations, setRegistrations] = useState<PendingVoterRegistration[]>([])
  const [securityCodes, setSecurityCodes] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(true)
  const [verifyingId, setVerifyingId] = useState<string | null>(null)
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
    const securityCode = securityCodes[registration.id] ?? ''
    if (securityCode.trim().length < 12) {
      setError('Enter a security code with at least 12 characters.')
      return
    }

    setVerifyingId(registration.id)
    try {
      await verifyVoterRegistration(registration.id, securityCode)
      setRegistrations((current) =>
        current.filter((entry) => entry.id !== registration.id),
      )
      setSecurityCodes((current) => {
        const next = { ...current }
        delete next[registration.id]
        return next
      })
      setStatusMessage(
        `@${registration.x_username} is verified. Send the security code privately.`,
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

  return (
    <section className="pending-members-panel" aria-labelledby="pending-members-title">
      <div className="pending-members-heading">
        <div>
          <h2 id="pending-members-title">
            <Users size={18} aria-hidden="true" />
            Voter Registrations
          </h2>
          <p>
            Review each answer, enter a security code, and verify to create an approved
            voter account. Send the code privately.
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
                <label className="sr-only" htmlFor={`security-code-${registration.id}`}>
                  Security code for @{registration.x_username}
                </label>
                <input
                  id={`security-code-${registration.id}`}
                  type="password"
                  autoComplete="new-password"
                  required
                  minLength={12}
                  maxLength={72}
                  placeholder="Set voter security code"
                  value={securityCodes[registration.id] ?? ''}
                  onChange={(event) =>
                    setSecurityCodes((current) => ({
                      ...current,
                      [registration.id]: event.target.value,
                    }))
                  }
                />
                <button
                  className="pending-member-approve"
                  type="submit"
                  disabled={verifyingId !== null}
                >
                  <Check size={15} aria-hidden="true" />
                  {verifyingId === registration.id
                    ? 'Verifying…'
                    : 'Verify & create account'}
                </button>
              </form>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

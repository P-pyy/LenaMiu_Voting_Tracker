import { useEffect, useState } from 'react'
import { KeyRound, Users } from 'lucide-react'
import {
  listApprovedVoterAccounts,
  replaceVoterSecurityCode,
  subscribeToApprovedVoterAccountChanges,
} from '../../services/voterRegistrations'
import type { VoterRegistrationRealtimeStatus } from '../../services/voterRegistrations'
import type { ApprovedVoterAccount } from '../../types/dashboard'

export default function ApprovedVoterAccounts() {
  const [voters, setVoters] = useState<ApprovedVoterAccount[]>([])
  const [securityCodes, setSecurityCodes] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(true)
  const [savingId, setSavingId] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [realtimeError, setRealtimeError] = useState('')
  const [statusMessage, setStatusMessage] = useState('')

  useEffect(() => {
    let mounted = true
    let requestId = 0
    const refresh = async () => {
      const currentRequestId = ++requestId
      try {
        const result = await listApprovedVoterAccounts()
        if (!mounted || currentRequestId !== requestId) return
        setVoters(result)
        setError('')
      } catch (loadFailure: unknown) {
        if (!mounted || currentRequestId !== requestId) return
        setError(
          loadFailure instanceof Error
            ? loadFailure.message
            : 'Unable to load approved voter accounts.',
        )
      } finally {
        if (mounted && currentRequestId === requestId) setLoading(false)
      }
    }
    void refresh()

    const unsubscribe = subscribeToApprovedVoterAccountChanges(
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

  const replaceCode = async (voter: ApprovedVoterAccount) => {
    setError('')
    setStatusMessage('')
    const securityCode = securityCodes[voter.id] ?? ''
    if (securityCode.trim().length < 12) {
      setError('Enter a replacement code with at least 12 characters.')
      return
    }

    setSavingId(voter.id)
    try {
      await replaceVoterSecurityCode(voter.id, securityCode)
      setSecurityCodes((current) => ({ ...current, [voter.id]: '' }))
      setStatusMessage(
        `The code for ${voter.display_name} was replaced. Send the new code privately.`,
      )
    } catch (replaceFailure: unknown) {
      setError(
        replaceFailure instanceof Error
          ? replaceFailure.message
          : 'Unable to replace this voter security code.',
      )
    } finally {
      setSavingId(null)
    }
  }

  return (
    <section className="pending-members-panel" aria-labelledby="approved-voters-title">
      <div className="pending-members-heading">
        <div>
          <h2 id="approved-voters-title">
            <Users size={18} aria-hidden="true" />
            Approved Voter Accounts
          </h2>
          <p>
            Login codes are passwords and stay hidden. Set a replacement if needed, then
            send it to the voter privately.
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
          Live voter-account updates are unavailable: {realtimeError}
        </p>
      )}
      {statusMessage && <p role="status">{statusMessage}</p>}
      {loading && <p role="status">Loading approved voter accounts…</p>}
      {!loading && !error && voters.length === 0 && (
        <p className="pending-members-empty">No approved voter accounts yet.</p>
      )}
      {!loading && voters.length > 0 && (
        <div className="admin-table-wrap">
          <table className="admin-table approved-voter-table">
            <thead>
              <tr>
                <th scope="col">Voter</th>
                <th scope="col">Security code</th>
                <th scope="col">Replace code</th>
              </tr>
            </thead>
            <tbody>
              {voters.map((voter) => (
                <tr key={voter.id}>
                  <td>{voter.display_name}</td>
                  <td>
                    <span className="admin-status admin-status--active">
                      <span aria-hidden="true" />
                      Set · hidden
                    </span>
                  </td>
                  <td>
                    <form
                      className="approved-voter-reset-form"
                      noValidate
                      onSubmit={(event) => {
                        event.preventDefault()
                        void replaceCode(voter)
                      }}
                    >
                      <label className="sr-only" htmlFor={`replacement-code-${voter.id}`}>
                        Replacement security code for {voter.display_name}
                      </label>
                      <input
                        id={`replacement-code-${voter.id}`}
                        type="password"
                        autoComplete="new-password"
                        required
                        minLength={12}
                        maxLength={72}
                        placeholder="Set a replacement code"
                        value={securityCodes[voter.id] ?? ''}
                        onChange={(event) =>
                          setSecurityCodes((current) => ({
                            ...current,
                            [voter.id]: event.target.value,
                          }))
                        }
                      />
                      <button
                        className="pending-member-approve"
                        type="submit"
                        disabled={savingId !== null}
                      >
                        <KeyRound size={15} aria-hidden="true" />
                        {savingId === voter.id ? 'Updating…' : 'Replace code'}
                      </button>
                    </form>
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

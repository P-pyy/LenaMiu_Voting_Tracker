import { useEffect, useState } from 'react'
import { KeyRound, Users } from 'lucide-react'
import {
  listApprovedVoterAccounts,
  replaceVoterSecurityCode,
  subscribeToApprovedVoterAccountChanges,
} from '../../services/voterRegistrations'
import type { VoterRegistrationRealtimeStatus } from '../../services/voterRegistrations'
import type { ApprovedVoterAccount } from '../../types/dashboard'
import { useLanguage } from '../../contexts/LanguageContext'

export default function ApprovedVoterAccounts() {
  const { t } = useLanguage()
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
        if (status === 'reconnected') void refresh()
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
            {t('Approved Voter Accounts')}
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
          {t('Live voter-account updates are unavailable: {error}', {
            error: t(realtimeError),
          })}
        </p>
      )}
      {statusMessage && <p role="status">{t(statusMessage)}</p>}
      {loading && <p role="status">{t('Loading approved voter accounts…')}</p>}
      {!loading && !error && voters.length === 0 && (
        <p className="pending-members-empty">{t('No approved voter accounts yet.')}</p>
      )}
      {!loading && voters.length > 0 && (
        <div className="admin-table-wrap">
          <table className="admin-table approved-voter-table">
            <thead>
              <tr>
                <th scope="col">{t('Voter')}</th>
                <th scope="col">{t('Security code')}</th>
                <th scope="col">{t('Replace code')}</th>
              </tr>
            </thead>
            <tbody>
              {voters.map((voter) => (
                <tr key={voter.id}>
                  <td>{voter.display_name}</td>
                  <td>
                    <span className="admin-status admin-status--active">
                      <span aria-hidden="true" />
                      {t('Set · hidden')}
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
                        {t('Replacement security code for {name}', {
                          name: voter.display_name,
                        })}
                      </label>
                      <input
                        id={`replacement-code-${voter.id}`}
                        type="password"
                        autoComplete="new-password"
                        required
                        minLength={12}
                        maxLength={72}
                        placeholder={t('Set a replacement code')}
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
                        {savingId === voter.id ? t('Updating…') : t('Replace code')}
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

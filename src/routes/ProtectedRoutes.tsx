import { useState } from 'react'
import { Navigate, Outlet } from 'react-router-dom'
import { useAuth } from '../contexts/useAuth'
import { useLanguage } from '../contexts/LanguageContext'
import LanguageSelector from '../components/shared/LanguageSelector'

export function RequireAuth() {
  const { t } = useLanguage()
  const { session, profile, loading, configured, error, signOut } = useAuth()
  const [signOutError, setSignOutError] = useState('')

  if (!configured) return <Navigate to="/" replace />
  if (loading) {
    return (
      <main className="auth-route-message" role="status">
        {t('Loading your team profile…')}
      </main>
    )
  }
  if (!session) return <Navigate to="/" replace />
  if (!profile) {
    return (
      <main className="auth-route-message">
        <LanguageSelector />
        <h1>{t('Team profile unavailable')}</h1>
        <p role="alert">
          {t(error || 'This login is not linked to an approved team profile.')}
        </p>
        {signOutError && <p role="alert">{t(signOutError)}</p>}
        <button
          type="button"
          onClick={() => {
            setSignOutError('')
            void signOut().catch((signOutFailure: unknown) => {
              setSignOutError(
                signOutFailure instanceof Error
                  ? signOutFailure.message
                  : 'Unable to sign out.',
              )
            })
          }}
        >
          {t('Return to sign in')}
        </button>
      </main>
    )
  }

  if (profile.role === 'member' && !profile.is_approved) {
    return (
      <main className="auth-route-message">
        <LanguageSelector />
        <h1>{t('Voter account awaiting approval')}</h1>
        <p>
          {t(
            'Your voter account has been created. An administrator must approve it before you can access the voting dashboard.',
          )}
        </p>
        {signOutError && <p role="alert">{t(signOutError)}</p>}
        <button
          type="button"
          onClick={() => {
            setSignOutError('')
            void signOut().catch((signOutFailure: unknown) => {
              setSignOutError(
                signOutFailure instanceof Error
                  ? signOutFailure.message
                  : 'Unable to sign out.',
              )
            })
          }}
        >
          {t('Sign out')}
        </button>
      </main>
    )
  }

  return <Outlet />
}

export function RequireAdmin() {
  const { profile } = useAuth()
  if (profile?.role !== 'admin') return <Navigate to="/admin/login" replace />
  return <Outlet />
}

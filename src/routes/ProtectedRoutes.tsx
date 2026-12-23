import { useState } from 'react'
import { Navigate, Outlet } from 'react-router-dom'
import { useAuth } from '../contexts/useAuth'

export function RequireAuth() {
  const { session, profile, loading, configured, error, signOut } = useAuth()
  const [signOutError, setSignOutError] = useState('')

  if (!configured) return <Navigate to="/" replace />
  if (loading) {
    return (
      <main className="auth-route-message" role="status">
        Loading your team profile…
      </main>
    )
  }
  if (!session) return <Navigate to="/" replace />
  if (!profile) {
    return (
      <main className="auth-route-message">
        <h1>Team profile unavailable</h1>
        <p role="alert">
          {error || 'This login is not linked to an approved team profile.'}
        </p>
        {signOutError && <p role="alert">{signOutError}</p>}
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
          Return to sign in
        </button>
      </main>
    )
  }

  if (profile.role === 'member' && !profile.is_approved) {
    return (
      <main className="auth-route-message">
        <h1>Voter account awaiting approval</h1>
        <p>
          Your voter account has been created. An administrator must approve it before you
          can access the voting dashboard.
        </p>
        {signOutError && <p role="alert">{signOutError}</p>}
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
          Sign out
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
